import { describe, expect, it } from "vitest";
import { buildMonographSpreads } from "../src/lib/monograph";
import type { Photograph } from "../src/lib/types";

function makePhoto(
  slug: string,
  width: number,
  height: number,
  extra: Partial<Photograph["editorial"]> = {},
): Photograph {
  return {
    slug,
    image: {
      width,
      height,
      galleryAvifSrcset: `/${slug}.avif ${width}w`,
      galleryWebpSrcset: `/${slug}.webp ${width}w`,
      exhibitionAvifSrcset: `/${slug}.avif ${width}w`,
      exhibitionWebpSrcset: `/${slug}.webp ${width}w`,
      fallbackSrc: `/${slug}.webp`,
      og: { url: `/og-${slug}.webp`, width: 449, height: 800 },
    },
    editorial: {
      title: slug,
      location: "Saúde, Rio de Janeiro",
      year: 2026,
      tags: [],
      ...extra,
    },
    technical: {
      camera: "Fujifilm X100VI",
      lens: "23mm f/2",
    },
    pigment: {
      dominant: "#c9965b",
      palette: ["#1e1b18", "#514338", "#8d745a", "#c9965b", "#ece0cf"],
      luminance: 0.45,
      warmth: 0.18,
      lightPhase: "golden",
    },
  };
}

describe("buildMonographSpreads", () => {
  it("returns empty array for empty series", () => {
    expect(buildMonographSpreads("Empty", [])).toEqual([]);
  });

  it("pairs portrait frames into diptychs and gives wide landscapes full spreads", () => {
    const photos = [
      makePhoto("wide-1", 1600, 1000),
      makePhoto("port-1", 1000, 1500),
      makePhoto("port-2", 1000, 1500),
      makePhoto("port-3", 1000, 1300),
    ];

    const spreads = buildMonographSpreads("Saúde, Rio de Janeiro", photos);

    expect(spreads.map((s) => s.kind)).toEqual([
      "cover",
      "full",
      "diptych",
      "full",
      "colophon",
    ]);

    const diptych = spreads[2];
    expect(diptych.kind).toBe("diptych");
    if (diptych.kind === "diptych") {
      expect(diptych.left.slug).toBe("port-1");
      expect(diptych.right.slug).toBe("port-2");
    }

    const colophon = spreads[4];
    expect(colophon.kind).toBe("colophon");
    if (colophon.kind === "colophon") {
      expect(colophon.count).toBe(4);
      expect(colophon.cameras).toEqual(["Fujifilm X100VI"]);
      expect(colophon.palette).toEqual(["#c9965b"]);
    }
  });
});
