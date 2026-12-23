import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { TechnicalMetadata } from "./types.ts";

export const digest = (bytes: Buffer | string) =>
  crypto.createHash("sha256").update(bytes).digest("hex");

export function masterName(id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error("Invalid master digest");
  return id + ".png";
}

export async function readMaster(id: string, root = ".gallery/masters") {
  const data = await fs.readFile(path.join(root, masterName(id)));
  if (digest(data) !== id) throw new Error("Master digest mismatch");
  return data;
}

export async function normalizeMaster(bytes: Buffer) {
  const image = sharp(bytes, {
    limitInputPixels: 100_000_000,
    failOn: "warning",
  });
  const info = await image.metadata();
  if (
    !["png", "jpeg", "webp", "tiff"].includes(info.format) ||
    (info.pages ?? 1) !== 1
  )
    throw new Error("Use a single-frame JPEG, PNG, WebP or TIFF");
  // Convert to display sRGB, bake in orientation, omit EXIF, IPTC, XMP and ICC.
  return image.rotate().toColourspace("srgb").png().toBuffer();
}

export function publicTechnical(meta: TechnicalMetadata) {
  const { camera, lens, focalLength, shutterSpeed, aperture, iso } = meta;
  return { camera, lens, focalLength, shutterSpeed, aperture, iso };
}
