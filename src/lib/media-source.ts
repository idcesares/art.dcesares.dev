import path from "node:path";

import fs from "node:fs/promises";
import sharp from "sharp";
import { readMaster } from "./masters.ts";
import type { Entry } from "./photograph-schema.ts";

export async function readPhotograph(entry: Entry, local: MediaSourceAdapter) {
  if (entry.master) {
    if (process.env.GALLERY_STANDINS === "1") {
      return sharp({
        create: { width: 64, height: 48, channels: 3, background: "gray" },
      })
        .png()
        .toBuffer();
    }
    return readMaster(entry.master);
  }
  return fs.readFile(local.resolveFilePath(entry.filename!));
}

export interface MediaSourceAdapter {
  resolveFilePath(filename: string): string;
}

export function createLocalMediaSource(rootDir: string): MediaSourceAdapter {
  const normalizedRoot = path.resolve(rootDir);

  return {
    resolveFilePath(filename: string): string {
      const candidate = path.resolve(normalizedRoot, filename);
      const relative = path.relative(normalizedRoot, candidate);

      if (
        relative.startsWith("..") ||
        path.isAbsolute(relative) ||
        relative === ""
      ) {
        throw new Error(
          `Media path "${filename}" resolves outside media root "${normalizedRoot}".`,
        );
      }

      return candidate;
    },
  };
}
