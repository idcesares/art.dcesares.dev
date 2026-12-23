import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { digest, masterName } from "../src/lib/masters.ts";

export interface Store {
  get(key: string): Promise<Buffer | undefined>;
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
    async get(Key) {
      try {
        const { Body } = await client.send(
          new GetObjectCommand({ Bucket, Key }),
        );
        if (!Body) throw new Error("Empty R2 response");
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
      const ContentType = Key.endsWith(".json")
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
  let existing = await store.get(key);
  if (!existing) {
    await store.create(key, data);
    existing = await store.get(key);
  }
  if (!existing?.equals(data))
    throw new Error("Remote object mismatch: " + key);
}

export async function fetchMaster(store: Store, id: string) {
  const data = await store.get(masterName(id));
  if (!data) throw new Error("Missing private master " + id);
  if (digest(data) !== id) throw new Error("Private master digest mismatch");
  return data;
}
