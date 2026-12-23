import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { PhotographImage } from "./types";

const GALLERY_EDGES = [240, 640, 768, 1280, 1920] as const;
// The filmstrip uses WebP directly. Fill the gaps on either side of 240px
// without creating a second format for images that never request it.
const THUMBNAIL_EDGES = [160, 384];
const WEBP_EDGES = [...GALLERY_EDGES, ...THUMBNAIL_EDGES].sort((a, b) => a - b);
const EXHIBITION_EDGES = [1280, 1920, 2400] as const;
const OG_MAX_EDGE = 800;

const PUBLIC_PHOTOS_DIR = path.resolve("public/photos");
const DIST_DIR = path.resolve("dist");
const DIST_PHOTOS_DIR = path.resolve("dist/photos");

export function buildPhotoUrl(filename: string, cdnBaseUrl?: string): string {
  const cleaned = cdnBaseUrl?.trim().replace(/\/+$/, "");
  if (cleaned) {
    return `${cleaned}/${filename}`;
  }
  return `/photos/${filename}`;
}

export function buildOgPhotoUrl(
  opaqueHash: string,
  cdnBaseUrl?: string,
): string {
  const cleaned = cdnBaseUrl?.trim().replace(/\/+$/, "");
  if (cleaned === "/media") {
    return `/media/og/${opaqueHash}.webp`;
  }
  if (cleaned) {
    return `${cleaned}/og-${opaqueHash}.webp`;
  }
  return `/photos/og-${opaqueHash}.webp`;
}

export function computeLongEdgeDimensions(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

// Cache work only within this build. Keys identify the actual encoded bytes.
const encoded = new Map<string, Promise<string>>();
async function encode(
  buffer: Buffer,
  hash: string,
  target: { width: number; height: number },
  format: "avif" | "webp",
  quality: number,
  mirror: boolean,
  og = false,
) {
  const cacheKey = [
    hash,
    target.width,
    target.height,
    format,
    quality,
    mirror,
    og,
  ].join(":");
  const existing = encoded.get(cacheKey);
  if (existing) return existing;
  const pending = (async () => {
    const pipeline = sharp(buffer).rotate().resize({
      width: target.width,
      height: target.height,
      fit: "inside",
      withoutEnlargement: true,
    });

    const bytes = await pipeline[format]({ quality, effort: 4 }).toBuffer();
    const id = crypto
      .createHash("sha256")
      .update(bytes)
      .digest("hex")
      .slice(0, 16);
    const name = (og ? "og-" : "") + id + "." + format;
    await fs.writeFile(path.join(PUBLIC_PHOTOS_DIR, name), bytes);
    if (mirror) await fs.writeFile(path.join(DIST_PHOTOS_DIR, name), bytes);
    return name;
  })();
  encoded.set(cacheKey, pending);
  try {
    return await pending;
  } catch (error) {
    encoded.delete(cacheKey);
    throw error;
  }
}

export async function generatePhotographDerivatives(
  _slug: string,
  buffer: Buffer,
): Promise<PhotographImage> {
  const cdnBaseUrl = process.env.PUBLIC_PHOTOS_CDN_URL?.trim();
  await fs.mkdir(PUBLIC_PHOTOS_DIR, { recursive: true });
  let mirrorToDist = false;
  if (!cdnBaseUrl) {
    try {
      await fs.access(DIST_DIR);
      await fs.mkdir(DIST_PHOTOS_DIR, { recursive: true });
      mirrorToDist = true;
    } catch {
      mirrorToDist = false;
    }
  }

  const meta = (await sharp(buffer).metadata()).autoOrient;
  const origWidth = meta.width ?? 1000;
  const origHeight = meta.height ?? 1000;
  const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");

  const uniqueEdges = new Set([...WEBP_EDGES, ...EXHIBITION_EDGES]);
  const renderedByEdge = new Map<
    number,
    { width: number; height: number; avifUrl: string; webpUrl: string }
  >();

  for (const edge of uniqueEdges) {
    const dims = computeLongEdgeDimensions(origWidth, origHeight, edge);
    // Only reduced previews use the display encodes. Keep full-size prints
    // byte-identical, even when the source is smaller than the requested edge.
    const preview = edge === 768 && Math.max(origWidth, origHeight) > edge;
    const webpOnly = THUMBNAIL_EDGES.includes(edge);
    const quality =
      edge >= 2400 && Math.max(...Object.values(dims)) > 1920 ? 92 : 90;
    const [avifName, webpName] = await Promise.all([
      webpOnly
        ? ""
        : encode(
            buffer,
            contentHash,
            dims,
            "avif",
            preview ? 70 : quality,
            mirrorToDist,
          ),
      encode(
        buffer,
        contentHash,
        dims,
        "webp",
        preview ? 86 : quality,
        mirrorToDist,
      ),
    ]);

    renderedByEdge.set(edge, {
      width: dims.width,
      height: dims.height,
      avifUrl: buildPhotoUrl(avifName, cdnBaseUrl),
      webpUrl: buildPhotoUrl(webpName, cdnBaseUrl),
    });
  }

  // Generate modest 800px WebP preview for social Open Graph cards
  const ogDims = computeLongEdgeDimensions(origWidth, origHeight, OG_MAX_EDGE);
  const ogName = await encode(
    buffer,
    contentHash,
    ogDims,
    "webp",
    82,
    mirrorToDist,
    true,
  );
  const ogHash = ogName.slice(3, -5);

  function buildSrcset(
    edges: readonly number[],
    kind: "avifUrl" | "webpUrl",
  ): string {
    const seenWidths = new Set<number>();
    const entries: string[] = [];
    for (const edge of edges) {
      const item = renderedByEdge.get(edge);
      if (!item || seenWidths.has(item.width)) continue;
      seenWidths.add(item.width);
      entries.push(`${item[kind]} ${item.width}w`);
    }
    return entries.join(", ");
  }

  const maxDims = computeLongEdgeDimensions(origWidth, origHeight, 2400);
  const fallbackItem = renderedByEdge.get(1920) ?? renderedByEdge.get(2400)!;

  return {
    width: maxDims.width,
    height: maxDims.height,
    galleryAvifSrcset: buildSrcset(GALLERY_EDGES, "avifUrl"),
    galleryWebpSrcset: buildSrcset(WEBP_EDGES, "webpUrl"),
    exhibitionAvifSrcset: buildSrcset(EXHIBITION_EDGES, "avifUrl"),
    exhibitionWebpSrcset: buildSrcset(EXHIBITION_EDGES, "webpUrl"),
    fallbackSrc: fallbackItem.webpUrl,
    og: { url: buildOgPhotoUrl(ogHash, cdnBaseUrl), ...ogDims },
  };
}
