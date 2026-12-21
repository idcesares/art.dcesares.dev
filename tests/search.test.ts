import { describe, expect, it } from "vitest";
import {
  buildSearchIndex,
  filterPhotographs,
  shuffleTags,
  suggestTags,
} from "../src/lib/search";
import type { Photograph } from "../src/lib/types";

const PHOTOS: Photograph[] = [
  {
    slug: "conceicao-evaristo-mural",
    image: {
      width: 1024,
      height: 576,
      galleryAvifSrcset: "/mural.avif 1024w",
      galleryWebpSrcset: "/mural.webp 1024w",
      exhibitionAvifSrcset: "/mural.avif 1024w",
      exhibitionWebpSrcset: "/mural.webp 1024w",
      fallbackSrc: "/mural.webp",
      og: { url: "/og-mural.webp", width: 449, height: 800 },
    },
    editorial: {
      title: "Conceição Evaristo",
      caption: "Large-scale gable portrait mural framed between dark awnings.",
      location: "Saúde, Rio de Janeiro",
      year: 2026,
      series: "Saúde, Rio de Janeiro",
      tags: ["street-photography", "mural", "architecture"],
      curatedOrder: 4,
    },
    technical: {
      camera: "FUJIFILM X100V",
    },
  },
  {
    slug: "bafo-da-prainha-samba",
    image: {
      width: 1024,
      height: 819,
      galleryAvifSrcset: "/samba.avif 1024w",
      galleryWebpSrcset: "/samba.webp 1024w",
      exhibitionAvifSrcset: "/samba.avif 1024w",
      exhibitionWebpSrcset: "/samba.webp 1024w",
      fallbackSrc: "/samba.webp",
      og: { url: "/og-samba.webp", width: 449, height: 800 },
    },
    editorial: {
      title: "Bafo da Prainha",
      caption: "Evening samba circle under warm streetlights.",
      location: "Largo São Francisco da Prainha, Saúde, Rio de Janeiro",
      year: 2026,
      series: "Saúde, Rio de Janeiro",
      tags: ["street-photography", "samba", "night-life"],
      curatedOrder: 2,
    },
    technical: {},
  },
];

describe("search engine", () => {
  const index = buildSearchIndex(PHOTOS);

  it("matches title, caption, location, tags, and camera accent-insensitively", () => {
    expect(filterPhotographs(index, "conceicao").map((p) => p.slug)).toEqual([
      "conceicao-evaristo-mural",
    ]);
    expect(filterPhotographs(index, "streetlights").map((p) => p.slug)).toEqual([
      "bafo-da-prainha-samba",
    ]);
    expect(filterPhotographs(index, "x100v").map((p) => p.slug)).toEqual([
      "conceicao-evaristo-mural",
    ]);
    expect(filterPhotographs(index, "saude").map((p) => p.slug)).toHaveLength(2);
  });

  it("supports multi-word AND queries across fields", () => {
    expect(
      filterPhotographs(index, "saude samba").map((p) => p.slug),
    ).toEqual(["bafo-da-prainha-samba"]);
    expect(filterPhotographs(index, "saude snow")).toEqual([]);
  });

  it("suggests matching tags while typing and prioritizes prefix matches", () => {
    const allTags = ["street-photography", "mural", "architecture", "samba", "night-life"];
    expect(suggestTags(allTags, "sam")).toEqual(["samba"]);
    expect(suggestTags(allTags, "arch")).toEqual(["architecture"]);
    expect(suggestTags(allTags, "photo")).toEqual(["street-photography"]);
    expect(suggestTags(allTags, "   ")).toEqual([]);
  });

  it("shuffles tags deterministically for a given seed without mutating input", () => {
    const tags = ["a", "b", "c", "d", "e", "f"];
    const run1 = shuffleTags(tags, 123);
    const run2 = shuffleTags(tags, 123);
    const run3 = shuffleTags(tags, 999);

    expect(run1).toEqual(run2);
    expect(run1).not.toEqual(run3);
    expect(tags).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});
