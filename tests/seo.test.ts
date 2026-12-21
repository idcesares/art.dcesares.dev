import { describe, expect, it } from "vitest";
import {
  buildPhotographJsonLd,
  buildSeriesJsonLd,
  buildWebsiteJsonLd,
  renderLlmsFullTxt,
  renderLlmsTxt,
  renderSitemapXml,
  slugifySeries,
} from "../src/lib/seo";
import type { Photograph } from "../src/lib/types";

const SAMPLE_PHOTOS: Photograph[] = [
  {
    slug: "prainha-umbrellas",
    image: {
      width: 575,
      height: 1024,
      galleryAvifSrcset: "https://photos.dcesares.dev/prainha.avif 575w",
      galleryWebpSrcset: "https://photos.dcesares.dev/prainha.webp 575w",
      exhibitionAvifSrcset: "https://photos.dcesares.dev/prainha.avif 575w",
      exhibitionWebpSrcset: "/media/a9f3e2c18b407d12.webp 575w",
      fallbackSrc: "/media/a9f3e2c18b407d12.webp",
      og: { url: "/media/og/a9f3e2c18b407d12.webp", width: 449, height: 800 },
    },
    editorial: {
      title: "Under the Umbrellas",
      caption: "Afternoon tables beneath overhead wires.",
      location: "Largo São Francisco da Prainha, Saúde, Rio de Janeiro",
      year: 2026,
      series: "Saúde, Rio de Janeiro",
      tags: ["street-photography", "rio-de-janeiro"],
      curatedOrder: 1,
    },
    technical: {
      camera: "FUJIFILM X100V",
      coordinates: "22.8976° S, 43.1846° W",
    },
  },
];

describe("slugifySeries", () => {
  it("normalizes diacritics, punctuation, and whitespace into clean URL slugs", () => {
    expect(slugifySeries("Saúde, Rio de Janeiro")).toBe("saude-rio-de-janeiro");
    expect(slugifySeries("Conceição & Lapa (2026)")).toBe("conceicao-lapa-2026");
    expect(slugifySeries("Unseriesed")).toBe("unseriesed");
  });
});

describe("SEO JSON-LD builders", () => {
  it("links WebSite and Person entities back to dcesares.dev, Instagram @dcesares.art, and profiles without dated credentials", () => {
    const ld = buildWebsiteJsonLd("https://art.dcesares.dev", SAMPLE_PHOTOS);
    const serialized = JSON.stringify(ld);
    expect(serialized).toContain("https://dcesares.dev");
    expect(serialized).toContain("https://www.instagram.com/dcesares.art");
    expect(serialized).toContain("@dcesares.art");
    expect(serialized).toContain("https://www.linkedin.com/in/isaacdcesares");
    expect(serialized).toContain("https://orcid.org/0000-0002-4048-1561");
    expect(serialized).toContain("/images/isaac-portrait.webp");
    expect(serialized).toContain("researcher, educator, and developer");
    expect(serialized).not.toMatch(/UFRJ|master/i);
  });

  it("builds Photograph schema with creator backlink, location, and contentUrl", () => {
    const ld = buildPhotographJsonLd("https://art.dcesares.dev", SAMPLE_PHOTOS[0]);
    expect(ld["@type"]).toBe("Photograph");
    expect(ld.name).toBe("Under the Umbrellas");
    expect(ld.image).toMatchObject({
      "@type": "ImageObject",
      contentUrl: "https://art.dcesares.dev/media/og/a9f3e2c18b407d12.webp",
      width: 449,
      height: 800,
    });
    expect(ld.isPartOf?.["@id"]).toBe("https://art.dcesares.dev/series/saude-rio-de-janeiro/#series");
    expect(ld.creator.url).toBe("https://dcesares.dev");
  });

  it("keeps the portfolio identity independent of the cover and the complete gallery", () => {
    const site = "https://art.dcesares.dev/";
    const home = buildWebsiteJsonLd(site, SAMPLE_PHOTOS, "portfolio");
    const gallery = buildWebsiteJsonLd(site, SAMPLE_PHOTOS);
    expect(home["@graph"]).toContainEqual(expect.objectContaining({
      url: site, name: "Isaac D’Césares — Photography",
      mainEntity: expect.objectContaining({ "@type": "ItemList", numberOfItems: 1 }),
    }));
    expect(gallery["@graph"]).toContainEqual(expect.objectContaining({ url: site + "gallery/" }));
    expect(buildWebsiteJsonLd(site, [], "portfolio")["@graph"]).toContainEqual(
      expect.objectContaining({ url: site, name: "Isaac D’Césares — Photography" }),
    );
    expect(renderLlmsTxt(site, SAMPLE_PHOTOS)).toContain("[Photography portfolio](" + site + ")");
    expect(renderLlmsTxt(site, SAMPLE_PHOTOS)).toContain("[Gallery](" + site + "gallery/)");
  });

  it("builds Series CollectionPage schema with canonical series URL", () => {
    const ld = buildSeriesJsonLd(
      "https://art.dcesares.dev",
      "Saúde, Rio de Janeiro",
      "saude-rio-de-janeiro",
      SAMPLE_PHOTOS,
    );
    expect(ld["@type"]).toBe("CollectionPage");
    expect(ld.url).toBe("https://art.dcesares.dev/series/saude-rio-de-janeiro/");
  });
});

describe("GEO llms.txt, llms-full.txt, and sitemap.xml", () => {
  it("renders llms.txt with dcesares.dev backlink, Instagram, diptych, series URLs, and photograph URLs", () => {
    const txt = renderLlmsTxt("https://art.dcesares.dev", SAMPLE_PHOTOS);
    expect(txt).toContain("https://dcesares.dev");
    expect(txt).toContain("https://www.instagram.com/dcesares.art");
    expect(txt).toContain("https://art.dcesares.dev/diptych/");
    expect(txt).toContain("https://art.dcesares.dev/llms-full.txt");
    expect(txt).toContain("https://art.dcesares.dev/series/saude-rio-de-janeiro/");
    expect(txt).toContain("https://art.dcesares.dev/p/prainha-umbrellas/");
    expect(txt).not.toMatch(/UFRJ|master/i);
  });

  it("renders llms-full.txt with full editorial and technical metadata", () => {
    const full = renderLlmsFullTxt("https://art.dcesares.dev", SAMPLE_PHOTOS);
    expect(full).toContain("Under the Umbrellas");
    expect(full).toContain("Afternoon tables beneath overhead wires.");
    expect(full).toContain("FUJIFILM X100V");
    expect(full).toContain("22.8976° S, 43.1846° W");
    expect(full).toContain("https://dcesares.dev");
  });

  it("renders valid sitemap.xml including home, diptych, series, and photograph URLs", () => {
    const xml = renderSitemapXml("https://art.dcesares.dev", SAMPLE_PHOTOS);
    expect(xml).toContain("<loc>https://art.dcesares.dev/</loc>");
    expect(xml).toContain("<loc>https://art.dcesares.dev/gallery/</loc>");
    expect(xml).toContain("<loc>https://art.dcesares.dev/diptych/</loc>");
    expect(xml).toContain("<loc>https://art.dcesares.dev/series/saude-rio-de-janeiro/</loc>");
    expect(xml).toContain("<loc>https://art.dcesares.dev/p/prainha-umbrellas/</loc>");
  });
});
