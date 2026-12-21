import type { ArrangementMode, Photograph, SeriesGroup } from "./types";

const STANDALONE_SERIES_NAME = "Unseriesed";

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

function dateSortKey(photo: Photograph): string {
  if (photo.technical.capturedAt) {
    return photo.technical.capturedAt;
  }
  if (typeof photo.editorial.year === "number") {
    return `${String(photo.editorial.year).padStart(4, "0")}-00-00`;
  }
  return "0000-00-00";
}

function compareChronological(a: Photograph, b: Photograph): number {
  const dateCmp = dateSortKey(b).localeCompare(dateSortKey(a));
  if (dateCmp !== 0) return dateCmp;
  return a.slug.localeCompare(b.slug);
}

function compareCurated(a: Photograph, b: Photograph): number {
  const aHas = typeof a.editorial.curatedOrder === "number";
  const bHas = typeof b.editorial.curatedOrder === "number";
  if (aHas && bHas) {
    const diff = (a.editorial.curatedOrder as number) - (b.editorial.curatedOrder as number);
    if (diff !== 0) return diff;
  } else if (aHas) {
    return -1;
  } else if (bHas) {
    return 1;
  }
  return compareChronological(a, b);
}

export function groupBySeries(photographs: readonly Photograph[]): SeriesGroup[] {
  if (photographs.length === 0) return [];

  const buckets = new Map<string, Photograph[]>();
  const standalone: Photograph[] = [];

  for (const photo of photographs) {
    const seriesName = photo.editorial.series?.trim();
    if (seriesName) {
      const list = buckets.get(seriesName) ?? [];
      list.push(photo);
      buckets.set(seriesName, list);
    } else {
      standalone.push(photo);
    }
  }

  const groups: SeriesGroup[] = [];
  for (const [name, items] of buckets.entries()) {
    groups.push({ name, photographs: [...items].sort(compareCurated) });
  }
  if (standalone.length > 0) {
    groups.push({
      name: STANDALONE_SERIES_NAME,
      photographs: [...standalone].sort(compareCurated),
    });
  }

  return groups;
}

function compareWalk(a: Photograph, b: Photograph): number {
  const aLum = a.pigment?.luminance ?? 0.5;
  const bLum = b.pigment?.luminance ?? 0.5;
  if (Math.abs(bLum - aLum) > 0.0001) {
    return bLum - aLum; // Daylight -> Dusk -> Night arc
  }
  return compareCurated(a, b);
}

export function arrangePhotographs(
  photographs: readonly Photograph[],
  mode: ArrangementMode,
  seed: number = Date.now(),
): Photograph[] {
  const copy = [...photographs];

  if (mode === "curated") {
    return copy.sort(compareCurated);
  }

  if (mode === "chronological") {
    return copy.sort(compareChronological);
  }

  if (mode === "walk") {
    return copy.sort(compareWalk);
  }

  if (mode === "series") {
    return groupBySeries(copy).flatMap((group) => group.photographs);
  }

  // Shuffled (seeded Fisher-Yates)
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Alternate collections before taking a second print from any one of them.
 * Standalone work participates alongside named series. */
export function portfolioSpreads(photographs: readonly Photograph[]): Photograph[][] {
  const groups = groupBySeries(arrangePhotographs(photographs, "curated"));
  const sequence: Photograph[] = [];
  for (let i = 0; sequence.length < photographs.length; i++) {
    for (const group of groups) {
      const photo = group.photographs[i];
      if (photo) sequence.push(photo);
    }
  }

  // Pair slim verticals without cropping either print. Wider plates get a
  // spread of their own. An odd last portrait can always stand alone.
  const spreads: Photograph[][] = [];
  let pair: Photograph[] | undefined;
  for (const photo of sequence) {
    if (photo.image.width / photo.image.height > 0.72) {
      spreads.push([photo]);
    } else if (pair) {
      pair.push(photo);
      pair = undefined;
    } else {
      pair = [photo];
      spreads.push(pair);
    }
  }
  return spreads;
}

export function getAdjacentSlugs(
  photographs: readonly Photograph[],
  currentSlug: string,
): { prev: string | null; next: string | null } {
  if (photographs.length <= 1) {
    return { prev: null, next: null };
  }
  const index = photographs.findIndex((p) => p.slug === currentSlug);
  if (index === -1) {
    return { prev: null, next: null };
  }
  const prevIndex = (index - 1 + photographs.length) % photographs.length;
  const nextIndex = (index + 1) % photographs.length;
  return {
    prev: photographs[prevIndex].slug,
    next: photographs[nextIndex].slug,
  };
}
