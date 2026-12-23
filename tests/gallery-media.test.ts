import { it, expect } from "vitest";
import sharp from "sharp";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { scanInbox } from "../src/lib/inbox-scanner";
import {
  normalizeMaster,
  publicTechnical,
  digest,
  readMaster,
} from "../src/lib/masters";

it("normalizes rotated pixels without carrying embedded metadata", async () => {
  const bytes = await sharp({
    create: { width: 90, height: 60, channels: 3, background: "blue" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const master = await normalizeMaster(bytes);
  const info = await sharp(master).metadata();
  expect([info.width, info.height, info.exif, info.xmp, info.iptc]).toEqual([
    60,
    90,
    undefined,
    undefined,
    undefined,
  ]);
  expect(
    publicTechnical({
      camera: "Body",
      coordinates: "private",
      capturedAt: "1990-01-01",
    }),
  ).toEqual({ camera: "Body" });
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "batch-"));
  try {
    await fs.writeFile(path.join(root, "a.jpg"), bytes);
    await fs.writeFile(path.join(root, "b.jpg"), bytes);
    await fs.writeFile(path.join(root, "phone.heic"), bytes);
    const result = await scanInbox(root, path.join(root, "empty"));
    expect(result.items.map((x) => x.classification.status)).toEqual([
      "new",
      "duplicate",
    ]);
    expect(result.items[0].width).toBe(60);
    expect(result.unsupported).toEqual(["phone.heic"]);
    await fs.writeFile(path.join(root, digest(master) + ".png"), bytes);
    await expect(readMaster(digest(master), root)).rejects.toThrow(/digest/);
  } finally {
    await fs.rm(root, { recursive: true });
  }
});
