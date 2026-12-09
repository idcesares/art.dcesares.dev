import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { extractTechnicalMetadata } from "./exif.ts";
import type { TechnicalMetadata } from "./types.ts";

const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".tif",
  ".tiff",
]);
const NOTE_EXTENSIONS = new Set([".md", ".txt"]);
const LOW_RES_LONG_EDGE_THRESHOLD = 1200;

export interface ExistingCatalogImage {
  slug: string;
  filename: string;
  sha256: string;
  width: number;
  height: number;
  hasExif: boolean;
}

export interface InboxCandidateInput {
  filename: string;
  sha256: string;
  width: number;
  height: number;
  hasExif: boolean;
}

export type InboxClassification =
  | { status: "new" }
  | { status: "duplicate"; matchedSlug: string; reason: "exact-sha256" }
  | {
      status: "upgrade";
      matchedSlug: string;
      reason: "higher-resolution" | "exif-added";
    }
  | {
      status: "conflict";
      matchedSlug: string;
      reason: "not-higher-quality";
    };

export interface ContextNote {
  path: string;
  content: string;
}

export interface ScannedInboxItem {
  relativePath: string;
  absolutePath: string;
  filename: string;
  subfolder: string | null;
  sha256: string;
  width: number;
  height: number;
  bytes: number;
  technical: TechnicalMetadata;
  classification: InboxClassification;
  contextNotes: ContextNote[];
}

export interface CatalogSummary {
  totalPhotographs: number;
  slugs: string[];
  series: string[];
  tags: Record<string, number>;
  nextCuratedOrder: number;
}

export interface InboxScanReport {
  inboxDir: string;
  catalogDir: string;
  catalog: CatalogSummary;
  items: ScannedInboxItem[];
}

export interface CatalogAuditReport {
  totalPhotographs: number;
  seriesCounts: Record<string, number>;
  standaloneSlugs: string[];
  tags: Record<string, number>;
  lowResolutionSlugs: string[];
  missingExifSlugs: string[];
  missingCuratedOrderSlugs: string[];
  duplicateCuratedOrders: number[];
}

function slugFromFilename(filename: string): string {
  return path.basename(filename, path.extname(filename)).toLowerCase();
}

function hasAnyTechnicalMetadata(meta: TechnicalMetadata): boolean {
  return Object.keys(meta).length > 0;
}

export function classifyInboxCandidate(
  candidate: InboxCandidateInput,
  existing: readonly ExistingCatalogImage[],
): InboxClassification {
  const hashMatch = existing.find((item) => item.sha256 === candidate.sha256);
  if (hashMatch) {
    return {
      status: "duplicate",
      matchedSlug: hashMatch.slug,
      reason: "exact-sha256",
    };
  }

  const candidateSlug = slugFromFilename(candidate.filename);
  const nameMatch = existing.find(
    (item) =>
      item.filename.toLowerCase() === candidate.filename.toLowerCase() ||
      item.slug.toLowerCase() === candidateSlug,
  );

  if (!nameMatch) {
    return { status: "new" };
  }

  const candidatePixels = candidate.width * candidate.height;
  const existingPixels = nameMatch.width * nameMatch.height;

  if (candidatePixels > existingPixels) {
    return {
      status: "upgrade",
      matchedSlug: nameMatch.slug,
      reason: "higher-resolution",
    };
  }

  if (candidatePixels === existingPixels && candidate.hasExif && !nameMatch.hasExif) {
    return {
      status: "upgrade",
      matchedSlug: nameMatch.slug,
      reason: "exif-added",
    };
  }

  return {
    status: "conflict",
    matchedSlug: nameMatch.slug,
    reason: "not-higher-quality",
  };
}

interface ParsedYamlSummary {
  slug: string;
  filename: string;
  series?: string;
  tags: string[];
  curatedOrder?: number;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseSimplePhotographYaml(slug: string, raw: string): ParsedYamlSummary {
  let filename = `${slug}.jpg`;
  let series: string | undefined;
  let curatedOrder: number | undefined;
  const tags: string[] = [];
  let inTags = false;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (inTags) {
      if (trimmed.startsWith("- ")) {
        tags.push(unquote(trimmed.slice(2)));
        continue;
      }
      inTags = false;
    }

    const filenameMatch = /^filename:\s*(.+)$/.exec(trimmed);
    if (filenameMatch) {
      filename = unquote(filenameMatch[1]);
      continue;
    }

    const seriesMatch = /^series:\s*(.+)$/.exec(trimmed);
    if (seriesMatch) {
      series = unquote(seriesMatch[1]);
      continue;
    }

    const orderMatch = /^curatedOrder:\s*(\d+)/.exec(trimmed);
    if (orderMatch) {
      curatedOrder = Number(orderMatch[1]);
      continue;
    }

    if (/^tags:\s*$/.test(trimmed)) {
      inTags = true;
      continue;
    }

    const inlineTagsMatch = /^tags:\s*\[(.+)\]\s*$/.exec(trimmed);
    if (inlineTagsMatch) {
      for (const part of inlineTagsMatch[1].split(",")) {
        const cleaned = unquote(part);
        if (cleaned) tags.push(cleaned);
      }
    }
  }

  return { slug, filename, series, tags, curatedOrder };
}

async function inspectImageFile(filePath: string): Promise<{
  sha256: string;
  width: number;
  height: number;
  bytes: number;
  technical: TechnicalMetadata;
}> {
  const buffer = await fs.readFile(filePath);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const [meta, technical] = await Promise.all([
    sharp(buffer).rotate().metadata(),
    extractTechnicalMetadata(buffer),
  ]);
  return {
    sha256,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    bytes: buffer.length,
    technical,
  };
}

async function readExistingCatalog(catalogDir: string): Promise<{
  entries: ParsedYamlSummary[];
  images: ExistingCatalogImage[];
  summary: CatalogSummary;
}> {
  let dirEntries: string[] = [];
  try {
    dirEntries = await fs.readdir(catalogDir);
  } catch {
    return {
      entries: [],
      images: [],
      summary: {
        totalPhotographs: 0,
        slugs: [],
        series: [],
        tags: {},
        nextCuratedOrder: 1,
      },
    };
  }

  const yamlFiles = dirEntries.filter((f) => f.endsWith(".yaml")).sort();
  const entries: ParsedYamlSummary[] = [];
  const images: ExistingCatalogImage[] = [];
  const seriesSet = new Set<string>();
  const tags: Record<string, number> = {};
  let maxOrder = 0;

  for (const yamlFile of yamlFiles) {
    const slug = path.basename(yamlFile, ".yaml");
    const raw = await fs.readFile(path.join(catalogDir, yamlFile), "utf-8");
    const parsed = parseSimplePhotographYaml(slug, raw);
    entries.push(parsed);

    if (parsed.series) seriesSet.add(parsed.series);
    for (const tag of parsed.tags) {
      tags[tag] = (tags[tag] ?? 0) + 1;
    }
    if (typeof parsed.curatedOrder === "number" && parsed.curatedOrder > maxOrder) {
      maxOrder = parsed.curatedOrder;
    }

    const imgPath = path.join(catalogDir, parsed.filename);
    try {
      const info = await inspectImageFile(imgPath);
      images.push({
        slug,
        filename: parsed.filename,
        sha256: info.sha256,
        width: info.width,
        height: info.height,
        hasExif: hasAnyTechnicalMetadata(info.technical),
      });
    } catch {
      // Skip missing image files gracefully
    }
  }

  return {
    entries,
    images,
    summary: {
      totalPhotographs: entries.length,
      slugs: entries.map((e) => e.slug),
      series: Array.from(seriesSet).sort(),
      tags,
      nextCuratedOrder: maxOrder + 1,
    },
  };
}

async function walkFiles(dir: string, baseDir: string): Promise<string[]> {
  let results: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(await walkFiles(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full).replace(/\\/g, "/"));
    }
  }
  return results.sort();
}

export async function scanInbox(
  inboxDir: string,
  catalogDir: string,
): Promise<InboxScanReport> {
  const { images: existingImages, summary } = await readExistingCatalog(catalogDir);
  const relFiles = await walkFiles(inboxDir, inboxDir);

  const notesByFolder = new Map<string, ContextNote[]>();
  const imageRelPaths: string[] = [];

  for (const rel of relFiles) {
    const ext = path.extname(rel).toLowerCase();
    if (rel.toLowerCase() === "readme.md") continue;

    if (NOTE_EXTENSIONS.has(ext)) {
      const folder = path.posix.dirname(rel);
      const normalizedFolder = folder === "." ? "" : folder;
      const content = (
        await fs.readFile(path.join(inboxDir, rel), "utf-8")
      ).trim();
      if (content) {
        const list = notesByFolder.get(normalizedFolder) ?? [];
        list.push({ path: rel, content });
        notesByFolder.set(normalizedFolder, list);
      }
      continue;
    }

    if (IMAGE_EXTENSIONS.has(ext)) {
      imageRelPaths.push(rel);
    }
  }

  const items: ScannedInboxItem[] = [];

  for (const rel of imageRelPaths) {
    const abs = path.join(inboxDir, rel);
    const filename = path.posix.basename(rel);
    const dir = path.posix.dirname(rel);
    const subfolder = dir === "." ? null : dir;
    const info = await inspectImageFile(abs);

    // Collect global root notes + ancestor subfolder notes in order
    const contextNotes: ContextNote[] = [...(notesByFolder.get("") ?? [])];
    if (subfolder) {
      const segments = subfolder.split("/");
      let acc = "";
      for (const seg of segments) {
        acc = acc ? `${acc}/${seg}` : seg;
        contextNotes.push(...(notesByFolder.get(acc) ?? []));
      }
    }

    const classification = classifyInboxCandidate(
      {
        filename,
        sha256: info.sha256,
        width: info.width,
        height: info.height,
        hasExif: hasAnyTechnicalMetadata(info.technical),
      },
      existingImages,
    );

    items.push({
      relativePath: rel,
      absolutePath: abs,
      filename,
      subfolder,
      sha256: info.sha256,
      width: info.width,
      height: info.height,
      bytes: info.bytes,
      technical: info.technical,
      classification,
      contextNotes,
    });
  }

  return {
    inboxDir,
    catalogDir,
    catalog: summary,
    items,
  };
}

export async function auditCatalog(
  catalogDir: string,
): Promise<CatalogAuditReport> {
  const { entries, images, summary } = await readExistingCatalog(catalogDir);
  const imageBySlug = new Map(images.map((img) => [img.slug, img]));

  const seriesCounts: Record<string, number> = {};
  const standaloneSlugs: string[] = [];
  const lowResolutionSlugs: string[] = [];
  const missingExifSlugs: string[] = [];
  const missingCuratedOrderSlugs: string[] = [];
  const seenOrders = new Set<number>();
  const duplicateOrders = new Set<number>();

  for (const entry of entries) {
    if (entry.series) {
      seriesCounts[entry.series] = (seriesCounts[entry.series] ?? 0) + 1;
    } else {
      standaloneSlugs.push(entry.slug);
    }

    if (typeof entry.curatedOrder === "number") {
      if (seenOrders.has(entry.curatedOrder)) {
        duplicateOrders.add(entry.curatedOrder);
      }
      seenOrders.add(entry.curatedOrder);
    } else {
      missingCuratedOrderSlugs.push(entry.slug);
    }

    const img = imageBySlug.get(entry.slug);
    if (img) {
      if (Math.max(img.width, img.height) <= LOW_RES_LONG_EDGE_THRESHOLD) {
        lowResolutionSlugs.push(entry.slug);
      }
      if (!img.hasExif) {
        missingExifSlugs.push(entry.slug);
      }
    }
  }

  return {
    totalPhotographs: summary.totalPhotographs,
    seriesCounts,
    standaloneSlugs,
    tags: summary.tags,
    lowResolutionSlugs,
    missingExifSlugs,
    missingCuratedOrderSlugs,
    duplicateCuratedOrders: Array.from(duplicateOrders).sort((a, b) => a - b),
  };
}
