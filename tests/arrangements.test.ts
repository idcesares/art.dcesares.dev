import { describe, expect, it } from "vitest";
import {
  arrangePhotographs,
  getAdjacentSlugs,
  groupBySeries,
  portfolioSpreads,
} from "../src/lib/arrangements";
import type { Photograph } from "../src/lib/types";

function makePhoto(
  slug: string,
  overrides: {
    curatedOrder?: number;
    series?: string;
    year?: number;
    capturedAt?: string;
  } = {},
): Photograph {
  return {
    slug,
    image: {
      width: 1000,
      height: 1000,
      galleryAvifSrcset: `/${slug}.avif 1000w`,
      galleryWebpSrcset: `/${slug}.webp 1000w`,
      exhibitionAvifSrcset: `/${slug}.avif 1000w`,
      exhibitionWebpSrcset: `/${slug}.webp 1000w`,
      fallbackSrc: `/${slug}.webp`,
      og: { url: `/og-${slug}.webp`, width: 449, height: 800 },
    },
    editorial: {
      title: slug,
      tags: [],
      curatedOrder: overrides.curatedOrder,
      series: overrides.series,
      year: overrides.year,
    },
    technical: {
      capturedAt: overrides.capturedAt,
    },
  };
}

const SAMPLE: Photograph[] = [
  makePhoto("alpha", { curatedOrder: 3, series: "Saúde", capturedAt: "2026-03-10" }),
  makePhoto("beta", { curatedOrder: 1, series: "Saúde", capturedAt: "2026-05-01" }),
  makePhoto("gamma", { year: 2025 }),
  makePhoto("delta", { curatedOrder: 2, series: "Lapa", capturedAt: "2026-04-15" }),
  makePhoto("epsilon", { year: 2026 }),
];

describe("portfolioSpreads", () => {
  it("interleaves work across series and standalone photographs", () => {
    expect(portfolioSpreads(SAMPLE).flat().map(p => p.slug)).toEqual([
      "beta", "delta", "epsilon", "alpha", "gamma",
    ]);
    expect(portfolioSpreads([])).toEqual([]);
  });

  it("pairs slim portraits once, keeping landscapes and the last odd portrait intact", () => {
    const photos = ["a", "b", "c", "d"].map(slug => makePhoto(slug));
    for (const i of [0, 2, 3]) photos[i].image.width = 560;
    expect(portfolioSpreads(photos).map(group => group.map(p => p.slug))).toEqual([
      ["a", "c"], ["b"], ["d"],
    ]);
  });
});

describe("arrangePhotographs", () => {
  it("shuffled with a fixed seed is deterministic and does not mutate input", () => {
    const originalSlugs = SAMPLE.map((p) => p.slug);
    const run1 = arrangePhotographs(SAMPLE, "shuffled", 42).map((p) => p.slug);
    const run2 = arrangePhotographs(SAMPLE, "shuffled", 42).map((p) => p.slug);
    const run3 = arrangePhotographs(SAMPLE, "shuffled", 999).map((p) => p.slug);

    expect(run1).toEqual(run2);
    expect(run1).not.toEqual(run3);
    expect(SAMPLE.map((p) => p.slug)).toEqual(originalSlugs);
    expect([...run1].sort()).toEqual([...originalSlugs].sort());
  });

  it("curated sorts by curatedOrder ascending with unranked items after", () => {
    const slugs = arrangePhotographs(SAMPLE, "curated").map((p) => p.slug);
    expect(slugs).toEqual(["beta", "delta", "alpha", "epsilon", "gamma"]);
  });

  it("chronological sorts newest capture date or year first", () => {
    const slugs = arrangePhotographs(SAMPLE, "chronological").map((p) => p.slug);
    expect(slugs).toEqual(["beta", "delta", "alpha", "epsilon", "gamma"]);
  });

  it("series groups named series in order and places standalone works last", () => {
    const slugs = arrangePhotographs(SAMPLE, "series").map((p) => p.slug);
    expect(slugs).toEqual(["beta", "alpha", "delta", "epsilon", "gamma"]);
  });

  it("walk sorts from brightest daylight to darkest night", () => {
    const withLight: Photograph[] = [
      { ...makePhoto("night"), pigment: { dominant: "#111111", palette: [], luminance: 0.14, warmth: 0.1, lightPhase: "night" } },
      { ...makePhoto("noon"), pigment: { dominant: "#eeeeee", palette: [], luminance: 0.82, warmth: 0.05, lightPhase: "daylight" } },
      { ...makePhoto("dusk"), pigment: { dominant: "#776655", palette: [], luminance: 0.38, warmth: 0.15, lightPhase: "golden" } },
    ];
    const slugs = arrangePhotographs(withLight, "walk").map((p) => p.slug);
    expect(slugs).toEqual(["noon", "dusk", "night"]);
  });
});

describe("groupBySeries", () => {
  it("groups named series and collects ungrouped photographs under Unseriesed", () => {
    const groups = groupBySeries(SAMPLE);
    expect(groups.map((g) => g.name)).toEqual(["Saúde", "Lapa", "Unseriesed"]);
    expect(groups[0].photographs.map((p) => p.slug)).toEqual(["beta", "alpha"]);
    expect(groups[1].photographs.map((p) => p.slug)).toEqual(["delta"]);
    expect(groups[2].photographs.map((p) => p.slug)).toEqual(["epsilon", "gamma"]);
  });

  it("handles an empty catalog cleanly", () => {
    expect(groupBySeries([])).toEqual([]);
  });
});

describe("getAdjacentSlugs", () => {
  it("wraps around for first and last items", () => {
    const ordered = arrangePhotographs(SAMPLE, "curated");
    expect(getAdjacentSlugs(ordered, "beta")).toEqual({
      prev: "gamma",
      next: "delta",
    });
    expect(getAdjacentSlugs(ordered, "gamma")).toEqual({
      prev: "epsilon",
      next: "beta",
    });
  });

  it("returns nulls for single-item or missing slug", () => {
    expect(getAdjacentSlugs([SAMPLE[0]], "alpha")).toEqual({
      prev: null,
      next: null,
    });
    expect(getAdjacentSlugs(SAMPLE, "nonexistent")).toEqual({
      prev: null,
      next: null,
    });
  });
});
