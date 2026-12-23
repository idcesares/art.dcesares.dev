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

function opaqueId(seed: string): string {
  return crypto.createHash("sha256").update(seed).digest("hex").slice(0, 16);
}

async function ensureDerivative(
  buffer: Buffer,
  outFile: string,
  target: { width: number; height: number },
  format: "avif" | "webp",
  quality: number,
): Promise<void> {
  try {
    await fs.access(outFile);
    return;
  } catch {
    // Generate file below
  }

  const pipeline = sharp(buffer)
    .rotate()
    .resize({
      width: target.width,
      height: target.height,
      fit: "inside",
      withoutEnlargement: true,
    });

  if (format === "avif") {
    await pipeline.avif({ quality, effort: 4 }).toFile(outFile);
  } else {
    await pipeline.webp({ quality, effort: 4 }).toFile(outFile);
  }
}

export async function generatePhotographDerivatives(
  slug: string,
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
    const recipe = preview ? ":avif70-webp86" : "";
    const id = opaqueId(`${slug}:${contentHash}:${dims.width}x${dims.height}${recipe}`);
    const avifName = `${id}.avif`;
    const webpName = `${id}.webp`;
    const quality = edge >= 2400 ? 92 : 90;

    const avifPublic = path.join(PUBLIC_PHOTOS_DIR, avifName);
    const webpPublic = path.join(PUBLIC_PHOTOS_DIR, webpName);

    await Promise.all([
      !webpOnly && ensureDerivative(buffer, avifPublic, dims, "avif", preview ? 70 : quality),
      ensureDerivative(buffer, webpPublic, dims, "webp", preview ? 86 : quality),
    ]);

    if (mirrorToDist) {
      await Promise.all([
        !webpOnly && fs.copyFile(avifPublic, path.join(DIST_PHOTOS_DIR, avifName)),
        fs.copyFile(webpPublic, path.join(DIST_PHOTOS_DIR, webpName)),
      ]);
    }

    renderedByEdge.set(edge, {
      width: dims.width,
      height: dims.height,
      avifUrl: buildPhotoUrl(avifName, cdnBaseUrl),
      webpUrl: buildPhotoUrl(webpName, cdnBaseUrl),
    });
  }

  // Generate modest 800px WebP preview for social Open Graph cards
  const ogDims = computeLongEdgeDimensions(origWidth, origHeight, OG_MAX_EDGE);
  const ogHash = opaqueId(`og:${slug}:${contentHash}`);
  const ogFilename = `og-${ogHash}.webp`;
  const ogPublic = path.join(PUBLIC_PHOTOS_DIR, ogFilename);
  await ensureDerivative(buffer, ogPublic, ogDims, "webp", 82);
  if (mirrorToDist) {
    await fs.copyFile(ogPublic, path.join(DIST_PHOTOS_DIR, ogFilename));
  }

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
