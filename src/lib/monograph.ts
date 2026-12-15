import type { Photograph } from "./types";

export interface CoverSpread {
  kind: "cover";
  spreadNumber: number;
  seriesName: string;
  lead: Photograph;
  yearSpan: string;
  count: number;
  locations: string[];
}

export interface FullPlateSpread {
  kind: "full";
  spreadNumber: number;
  plateNumber: number;
  photograph: Photograph;
}

export interface DiptychSpread {
  kind: "diptych";
  spreadNumber: number;
  leftPlateNumber: number;
  rightPlateNumber: number;
  left: Photograph;
  right: Photograph;
}

export interface ColophonSpread {
  kind: "colophon";
  spreadNumber: number;
  seriesName: string;
  count: number;
  yearSpan: string;
  locations: string[];
  cameras: string[];
  lenses: string[];
  palette: string[];
}

export type MonographSpread =
  | CoverSpread
  | FullPlateSpread
  | DiptychSpread
  | ColophonSpread;

function isWideLandscape(photo: Photograph): boolean {
  return photo.image.width / Math.max(1, photo.image.height) >= 1.32;
}

function extractYearSpan(photographs: readonly Photograph[]): string {
  const years = Array.from(
    new Set(
      photographs
        .map((p) => p.technical.capturedAt?.slice(0, 4) ?? (p.editorial.year ? String(p.editorial.year) : ""))
        .filter((y) => y && y !== "0000"),
    ),
  ).sort();
  if (years.length === 0) return "";
  if (years.length === 1) return years[0];
  return `${years[0]}–${years[years.length - 1]}`;
}

export function buildMonographSpreads(
  seriesName: string,
  photographs: readonly Photograph[],
): MonographSpread[] {
  if (photographs.length === 0) return [];

  const yearSpan = extractYearSpan(photographs);
  const locations = Array.from(
    new Set(
      photographs
        .map((p) => p.editorial.location?.trim())
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const cameras = Array.from(
    new Set(
      photographs
        .map((p) => p.technical.camera?.trim())
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const lenses = Array.from(
    new Set(
      photographs
        .map((p) => p.technical.lens?.trim())
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const palette = Array.from(
    new Set(
      photographs
        .map((p) => p.pigment?.dominant)
        .filter((v): v is string => Boolean(v)),
    ),
  ).slice(0, 8);

  const spreads: MonographSpread[] = [];
  let spreadNumber = 1;

  // 1. Cover Spread (uses first photograph as the cover plate)
  spreads.push({
    kind: "cover",
    spreadNumber: spreadNumber++,
    seriesName,
    lead: photographs[0],
    yearSpan,
    count: photographs.length,
    locations,
  });

  // 2. Plate Spreads — pair compatible portrait/balanced plates into diptychs,
  //    give wide landscape plates a full spread with editorial margin notes.
  let i = 0;
  while (i < photographs.length) {
    const current = photographs[i];
    const next = photographs[i + 1];

    if (next && !isWideLandscape(current) && !isWideLandscape(next)) {
      spreads.push({
        kind: "diptych",
        spreadNumber: spreadNumber++,
        leftPlateNumber: i + 1,
        rightPlateNumber: i + 2,
        left: current,
        right: next,
      });
      i += 2;
    } else {
      spreads.push({
        kind: "full",
        spreadNumber: spreadNumber++,
        plateNumber: i + 1,
        photograph: current,
      });
      i += 1;
    }
  }

  // 3. Colophon Spread
  spreads.push({
    kind: "colophon",
    spreadNumber: spreadNumber++,
    seriesName,
    count: photographs.length,
    yearSpan,
    locations,
    cameras,
    lenses,
    palette,
  });

  return spreads;
}
