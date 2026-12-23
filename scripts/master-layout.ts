import { digest, masterName } from "../src/lib/masters.ts";
import { open } from "node:fs/promises";

export const partSize = 750_000;
export const singleLimit = 3_000_000;
export const manifestLimit = 48 * 1024;
const maxParts = 640;
export const maxBytes = partSize * maxParts;

function manifest(id: string, bytes: number, parts: string[]) {
  return JSON.stringify({ version: 1, id, bytes, parts });
}

// Fixed part lengths make offsets and object keys implicit. No paths come from JSON.
export function layout(id: string, data: Buffer) {
  if (digest(data) !== id) throw Error("Wrong approved master");
  if (data.length <= singleLimit) return undefined;
  if (data.length > maxBytes)
    throw Error("Master exceeds the 480000000-byte limit.");
  const parts: string[] = [];
  for (let i = 0; i < data.length; i += partSize)
    parts.push(digest(data.subarray(i, i + partSize)));
  const bytes = Buffer.from(manifest(id, data.length, parts));
  return {
    parts,
    encoded: bytes.toString("base64"),
    hash: digest(bytes),
    length: bytes.length,
  };
}

export function parseManifest(id: string, data: Buffer) {
  masterName(id);
  if (data.length > manifestLimit) throw Error("Oversized master manifest");
  const row = JSON.parse(data.toString());
  const { bytes, parts } = row;
  if (
    !Number.isSafeInteger(bytes) ||
    bytes <= singleLimit ||
    bytes > maxBytes ||
    !Array.isArray(parts) ||
    parts.length !== Math.ceil(bytes / partSize) ||
    parts.some(
      (hash) => typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash),
    ) ||
    !data.equals(Buffer.from(manifest(id, bytes, parts)))
  )
    throw Error("Invalid master manifest");
  return { bytes: bytes as number, parts: parts as string[] };
}

// Verify exactly the approved slice before emitting any bytes to the host.
export async function readPart(id: string, index: number, expected: string) {
  if (!Number.isInteger(index) || index < 0 || index >= maxParts)
    throw Error("Invalid part index");
  const file = await open(".gallery/masters/" + masterName(id), "r");
  try {
    const buffer = Buffer.alloc(partSize);
    const { bytesRead } = await file.read(
      buffer,
      0,
      partSize,
      index * partSize,
    );
    const part = buffer.subarray(0, bytesRead);
    if (!bytesRead || digest(part) !== expected) throw Error("Part changed");
    return part;
  } finally {
    await file.close();
  }
}
