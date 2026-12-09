import path from "node:path";

/**
 * Seam for resolving Photograph media files.
 * v1 uses local repository files; future object storage (Vercel Blob / R2)
 * swaps only this adapter (see docs/adr/0001-static-astro-with-local-media-seam.md).
 */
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
