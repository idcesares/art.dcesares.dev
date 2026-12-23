import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { digest, masterName } from "../src/lib/masters.ts";

import {
  layout,
  manifestLimit,
  parseManifest,
  partSize,
} from "./master-layout.ts";

export interface Store {
  get(key: string, limit?: number): Promise<Buffer | undefined>;
  create(key: string, data: Buffer): Promise<void>;
}
export function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error("Missing " + name);
  return value;
}

export function r2(role: "MASTER" | "MEDIA"): Store {
  const account = required("CLOUDFLARE_ACCOUNT_ID");
  if (!/^[a-f0-9]{32}$/.test(account))
    throw new Error("Invalid Cloudflare account");
  const delivery = "art-dcesares-photos";
  const Bucket = role === "MASTER" ? required("MASTER_BUCKET") : delivery;
  if (role === "MASTER" && Bucket === delivery)
    throw new Error("Use a separate private master bucket");
  const client = new S3Client({
    region: "auto",
    endpoint: "https://" + account + ".r2.cloudflarestorage.com",
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: required(role + "_ACCESS_KEY_ID"),
      secretAccessKey: required(role + "_SECRET_ACCESS_KEY"),
    },
  });
  return {
    async get(Key, limit) {
      try {
        const { Body, ContentLength } = await client.send(
          new GetObjectCommand({ Bucket, Key }),
        );
        if (!Body) throw new Error("Empty R2 response");
        if (
          limit !== undefined &&
          (ContentLength === undefined || ContentLength > limit)
        ) {
          if ("destroy" in Body) Body.destroy();
          throw Error("Oversized private object");
        }
        return Buffer.from(await Body.transformToByteArray());
      } catch (error) {
        if (
          error instanceof S3ServiceException &&
          error.$metadata.httpStatusCode === 404
        )
          return undefined;
        throw error;
      }
    },
    async create(Key, Body) {
      const ContentType =
        Key.endsWith(".manifest") || Key.endsWith(".part")
          ? "application/octet-stream"
          : Key.endsWith(".json")
            ? "application/json"
            : "image/" + Key.split(".").pop();
      try {
        await client.send(
          new PutObjectCommand({
            Bucket,
            Key,
            Body,
            ContentType,
            IfNoneMatch: "*",
          }),
        );
      } catch (error) {
        // A simultaneous upload may have won. Always verify the stored bytes next.
        if (!(
          error instanceof S3ServiceException &&
          error.$metadata.httpStatusCode === 412
        ))
          throw error;
      }
    },
  };
}

export async function ensureObject(store: Store, key: string, data: Buffer) {
  let existing = await store.get(key, data.length);
  if (!existing) {
    await store.create(key, data);
    existing = await store.get(key, data.length);
  }
  if (!existing?.equals(data))
    throw new Error("Remote object mismatch: " + key);
}

export async function fetchMaster(store: Pick<Store, "get">, id: string) {
  const name = masterName(id);
  const manifest = await store.get(id + ".v1.manifest", manifestLimit);
  let data: Buffer;
  if (manifest) {
    const { bytes, parts } = parseManifest(id, manifest);
    data = Buffer.alloc(bytes);
    for (const [i, hash] of parts.entries()) {
      const offset = i * partSize;
      const length = Math.min(partSize, bytes - offset);
      const part = await store.get(hash + ".part", length);
      if (!part || part.length !== length || digest(part) !== hash)
        throw Error("Missing or invalid master part");
      part.copy(data, offset);
    }
  } else {
    const single = await store.get(name);
    if (!single) throw Error("Missing private master " + id);
    data = single;
  }
  if (digest(data) !== id) throw Error("Private master digest mismatch");
  return data;
}

// S3 is also a fallback for a partially completed native batch. Never keep
// two representations of a completed immutable master.
export async function ensureMaster(store: Store, id: string, data: Buffer) {
  const key = masterName(id);
  if (digest(data) !== id) throw Error("Incorrect master digest");
  if (await store.get(id + ".v1.manifest", manifestLimit)) {
    const existing = await fetchMaster(store, id);
    if (!existing.equals(data)) throw Error("Master collision");
    return;
  }
  const plan = layout(id, data);
  if (!plan) return ensureObject(store, key, data);
  const single = await store.get(key, data.length);
  if (single) {
    if (!single.equals(data)) throw Error("Master collision");
    return;
  }
  for (const [index, hash] of plan.parts.entries()) {
    await ensureObject(
      store,
      hash + ".part",
      data.subarray(index * partSize, (index + 1) * partSize),
    );
  }
  await ensureObject(
    store,
    id + ".v1.manifest",
    Buffer.from(plan.encoded, "base64"),
  );
}
