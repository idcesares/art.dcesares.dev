import type { Photograph } from "./types";

export interface SearchIndexItem {
  slug: string;
  title: string;
  caption?: string;
  location?: string;
  series?: string;
  year?: number;
  tags: string[];
  thumbUrl: string;
  searchable: string;
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function buildSearchIndex(
  photographs: readonly Photograph[],
): SearchIndexItem[] {
  return photographs.map((photo) => {
    const haystack = [
      photo.editorial.title,
      photo.editorial.caption ?? "",
      photo.editorial.location ?? "",
      photo.editorial.series ?? "",
      photo.editorial.year ? String(photo.editorial.year) : "",
      photo.editorial.tags.join(" "),
      photo.technical.camera ?? "",
      photo.technical.lens ?? "",
      photo.technical.focalLength ?? "",
    ].join(" ");

    return {
      slug: photo.slug,
      title: photo.editorial.title,
      caption: photo.editorial.caption,
      location: photo.editorial.location,
      series: photo.editorial.series,
      year: photo.editorial.year,
      tags: photo.editorial.tags,
      thumbUrl: photo.image.fallbackSrc,
      searchable: normalizeSearchText(haystack),
    };
  });
}

export function collectUniqueTags(items: readonly SearchIndexItem[]): string[] {
  const set = new Set<string>();
  for (const item of items) {
    for (const tag of item.tags) {
      if (tag.trim()) set.add(tag.trim());
    }
  }
  return Array.from(set).sort();
}

export function filterPhotographs(
  items: readonly SearchIndexItem[],
  query: string,
): SearchIndexItem[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  return items.filter((item) =>
    tokens.every((token) => item.searchable.includes(token)),
  );
}

export function suggestTags(
  allTags: readonly string[],
  query: string,
  limit = 6,
): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];

  // Match against the last word being typed so multi-word queries still suggest tags
  const parts = normalized.split(/\s+/).filter(Boolean);
  const activeToken = parts[parts.length - 1] ?? "";
  if (!activeToken) return [];

  const prefixMatches: string[] = [];
  const substringMatches: string[] = [];

  for (const tag of allTags) {
    const normTag = normalizeSearchText(tag);
    if (normTag.startsWith(activeToken)) {
      prefixMatches.push(tag);
    } else if (normTag.includes(activeToken)) {
      substringMatches.push(tag);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleTags(
  tags: readonly string[],
  seed: number = Date.now(),
): string[] {
  const copy = [...tags];
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
