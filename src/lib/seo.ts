import { arrangePhotographs, groupBySeries } from "./arrangements";
import type { Photograph } from "./types";

export const SITE_URL = "https://art.dcesares.dev";
export const MAIN_SITE_URL = "https://dcesares.dev";
export const DESIGN_SYSTEM_URL = "https://membrane-palette.dcesares.dev";
export const INSTAGRAM_URL = "https://www.instagram.com/dcesares.art";
export const INSTAGRAM_HANDLE = "@dcesares.art";
export const GITHUB_URL = "https://github.com/idcesares";
export const LINKEDIN_URL = "https://www.linkedin.com/in/isaacdcesares";
export const ORCID_URL = "https://orcid.org/0000-0002-4048-1561";
export const AUTHOR_NAME = "Isaac D'Césares";
export const AUTHOR_MOTTO = "researcher, educator, and developer";
export const AUTHOR_PORTRAIT_PATH = "/images/isaac-portrait.webp";
export const PORTFOLIO_TITLE = "Isaac D’Césares — Photography";
export const PORTFOLIO_DESCRIPTION = "Photographs by Isaac D’Césares exploring street life, architecture and everyday gestures through light and color. Browse selected works and photographic series.";

export function slugifySeries(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveAbsoluteUrl(siteUrl: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const base = siteUrl.replace(/\/+$/, "");
  const cleanPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${cleanPath}`;
}

function buildPersonEntity(siteUrl: string = SITE_URL) {
  return {
    "@type": "Person",
    "@id": `${MAIN_SITE_URL}/#person`,
    name: AUTHOR_NAME,
    alternateName: [INSTAGRAM_HANDLE, "@idcesares"],
    description: `${AUTHOR_NAME} — ${AUTHOR_MOTTO}.`,
    url: MAIN_SITE_URL,
    image: resolveAbsoluteUrl(siteUrl, AUTHOR_PORTRAIT_PATH),
    sameAs: [
      MAIN_SITE_URL,
      SITE_URL,
      INSTAGRAM_URL,
      GITHUB_URL,
      LINKEDIN_URL,
      ORCID_URL,
    ],
  };
}

function photographList(base: string, photographs: readonly Photograph[]) {
  return {
    "@type": "ItemList",
    numberOfItems: photographs.length,
    itemListElement: photographs.map((p, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      url: `${base}/p/${p.slug}/`,
      name: p.editorial.title,
    })),
  };
}

export function buildWebsiteJsonLd(
  siteUrl: string,
  photographs: readonly Photograph[],
  page: "portfolio" | "gallery" = "gallery",
) {
  const base = siteUrl.replace(/\/+$/, "");
  const home = page === "portfolio";
  const ordered = home ? photographs : arrangePhotographs(photographs, "curated");
  const cover = ordered[0];
  const url = home ? `${base}/` : `${base}/gallery/`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      buildPersonEntity(base),
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        name: "art.dcesares.dev",
        url: `${base}/`,
        description: `Personal photography gallery by ${AUTHOR_NAME} (${AUTHOR_MOTTO}).`,
        inLanguage: "en",
        creator: { "@id": `${MAIN_SITE_URL}/#person` },
        isPartOf: {
          "@type": "WebSite",
          name: "dcesares.dev",
          url: MAIN_SITE_URL,
        },
      },
      {
        "@type": "ImageGallery",
        "@id": `${url}#gallery`,
        name: home ? PORTFOLIO_TITLE : "art.dcesares.dev — Photography",
        url,
        isPartOf: { "@id": `${base}/#website` },
        description: home ? PORTFOLIO_DESCRIPTION : `Exploratory photography showcase by ${AUTHOR_NAME}, ${AUTHOR_MOTTO}.`,
        creator: { "@id": `${MAIN_SITE_URL}/#person` },
        ...(cover
          ? { image: resolveAbsoluteUrl(base, cover.image.og.url) }
          : {}),
        mainEntity: photographList(base, ordered),
      },
    ],
  };
}

export function buildPhotographJsonLd(siteUrl: string, photo: Photograph) {
  const base = siteUrl.replace(/\/+$/, "");
  const pageUrl = `${base}/p/${photo.slug}/`;
  const imageUrl = resolveAbsoluteUrl(base, photo.image.og.url);

  return {
    "@context": "https://schema.org",
    "@type": "Photograph",
    "@id": `${pageUrl}#photograph`,
    name: photo.editorial.title,
    description:
      photo.editorial.caption ??
      `${photo.editorial.title} — photography by ${AUTHOR_NAME}.`,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    image: {
      "@type": "ImageObject",
      contentUrl: imageUrl,
      width: photo.image.og.width,
      height: photo.image.og.height,
      caption: photo.editorial.caption ?? photo.editorial.title,
      creator: { "@id": `${MAIN_SITE_URL}/#person` },
    },
    ...(photo.editorial.series && {
      isPartOf: { "@id": `${base}/series/${slugifySeries(photo.editorial.series)}/#series` },
    }),
    creator: buildPersonEntity(base),
    copyrightHolder: { "@id": `${MAIN_SITE_URL}/#person` },
    copyrightNotice: `© ${photo.editorial.year ?? 2026} ${AUTHOR_NAME}. All rights reserved. Presented for viewing only.`,
    ...(photo.editorial.location
      ? {
          contentLocation: {
            "@type": "Place",
            name: photo.editorial.location,
          },
        }
      : {}),
    ...(photo.technical.capturedAt || photo.editorial.year
      ? {
          dateCreated:
            photo.technical.capturedAt ?? String(photo.editorial.year),
        }
      : {}),
    ...(photo.editorial.tags.length > 0
      ? { keywords: photo.editorial.tags.join(", ") }
      : {}),
  };
}

export function buildSeriesJsonLd(
  siteUrl: string,
  seriesName: string,
  seriesSlug: string,
  photographs: readonly Photograph[],
  cover = photographs[0],
) {
  const base = siteUrl.replace(/\/+$/, "");
  const url = `${base}/series/${seriesSlug}/`;

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#series`,
    name: `${seriesName} — Photography Series`,
    url,
    description: `${photographs.length} photographs in the ${seriesName} series by ${AUTHOR_NAME} (${AUTHOR_MOTTO}).`,
    isPartOf: { "@id": `${base}/#website` },
    creator: buildPersonEntity(base),
    ...(cover
      ? { image: resolveAbsoluteUrl(base, cover.image.og.url) }
      : {}),
    mainEntity: photographList(base, photographs),
  };
}

export function buildDiptychJsonLd(
  siteUrl: string,
  photographs: readonly Photograph[],
) {
  const base = siteUrl.replace(/\/+$/, "");
  const url = `${base}/diptych/`;
  const cover = photographs[0];

  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#diptych`,
    name: "Diptych Studio — art.dcesares.dev",
    url,
    description: `Side-by-side diptych studio for pairing photographs by ${AUTHOR_NAME} (${AUTHOR_MOTTO}) and exploring shared tonal pigments.`,
    isPartOf: { "@id": `${base}/#website` },
    creator: buildPersonEntity(base),
    ...(cover
      ? { image: resolveAbsoluteUrl(base, cover.image.og.url) }
      : {}),
  };
}

export function renderLlmsTxt(
  siteUrl: string,
  photographs: readonly Photograph[],
): string {
  const base = siteUrl.replace(/\/+$/, "");
  const ordered = arrangePhotographs(photographs, "curated");
  const groups = groupBySeries(ordered);

  const lines: string[] = [
    "# art.dcesares.dev",
    "",
    `> Personal photography showcase and exploratory gallery by ${AUTHOR_NAME} — ${AUTHOR_MOTTO}. Part of the [dcesares.dev](${MAIN_SITE_URL}) ecosystem, built on [The Membrane Palette](${DESIGN_SYSTEM_URL}).`,
    "",
    "## Ecosystem & Identity",
    "",
    `- Author: ${AUTHOR_NAME} (${AUTHOR_MOTTO})`,
    `- Main website: [${MAIN_SITE_URL}](${MAIN_SITE_URL})`,
    `- Instagram (photography): [${INSTAGRAM_HANDLE}](${INSTAGRAM_URL})`,
    `- GitHub: [${GITHUB_URL}](${GITHUB_URL})`,
    `- LinkedIn: [${LINKEDIN_URL}](${LINKEDIN_URL})`,
    `- ORCID: [${ORCID_URL}](${ORCID_URL})`,
    `- Design system: [The Membrane Palette](${DESIGN_SYSTEM_URL})`,
    `- Diptych Studio (side-by-side comparison): [diptych](${base}/diptych/)`,
    `- Complete machine-readable catalog: [llms-full.txt](${base}/llms-full.txt)`,
    `- Sitemap: [sitemap.xml](${base}/sitemap.xml)`,
    "",
    "## Viewing Surfaces",
    "",
    `- [Photography portfolio](${base}/) — selected work by ${AUTHOR_NAME} across the catalog`,
    `- [Gallery](${base}/gallery/) — editorial wall, contact sheet, studio table and light walk`,
    `- Monograph Photobook Spreads: available on every Series page`,
    `- Exhibition View: full-viewport inspection with Darkroom Mode, Adaptive Paper Wash, Optical Loupe, and 5-swatch Pigment Strip`,
    "",
    "## Series",
    "",
  ];

  for (const group of groups) {
    const slug = slugifySeries(group.name);
    lines.push(
      `- [${group.name}](${base}/series/${slug}/): ${group.photographs.length} ${group.photographs.length === 1 ? "photograph" : "photographs"}`,
    );
  }

  lines.push("", "## Photographs", "");
  for (const photo of ordered) {
    const context = [photo.editorial.location, photo.editorial.year]
      .filter(Boolean)
      .join(", ");
    const suffix = context ? ` — ${context}` : "";
    lines.push(`- [${photo.editorial.title}](${base}/p/${photo.slug}/)${suffix}`);
  }

  lines.push(
    "",
    "## Rights",
    "",
    `All photographs are © ${AUTHOR_NAME}, presented for viewing only. Contact via ${MAIN_SITE_URL} before reproducing or reusing any work.`,
    "",
  );

  return lines.join("\n");
}

export function renderLlmsFullTxt(
  siteUrl: string,
  photographs: readonly Photograph[],
): string {
  const base = siteUrl.replace(/\/+$/, "");
  const ordered = arrangePhotographs(photographs, "curated");
  const groups = groupBySeries(ordered);

  const lines: string[] = [
    "# art.dcesares.dev — Full Photography Catalog",
    "",
    `> Personal photography showcase by ${AUTHOR_NAME} (${AUTHOR_MOTTO}).`,
    `> Main site: ${MAIN_SITE_URL} | Instagram: ${INSTAGRAM_URL} (${INSTAGRAM_HANDLE}) | GitHub: ${GITHUB_URL} | LinkedIn: ${LINKEDIN_URL} | ORCID: ${ORCID_URL}`,
    `> Design system: ${DESIGN_SYSTEM_URL} | Gallery: ${base}/gallery/ | Diptych Studio: ${base}/diptych/`,
    "",
    `Total photographs: ${ordered.length} across ${groups.length} series.`,
    "",
  ];

  for (const group of groups) {
    const seriesSlug = slugifySeries(group.name);
    lines.push(
      `## Series: ${group.name}`,
      "",
      `- URL: ${base}/series/${seriesSlug}/`,
      `- Count: ${group.photographs.length}`,
      "",
    );

    for (const photo of group.photographs) {
      lines.push(`### ${photo.editorial.title}`, "");
      lines.push(`- URL: ${base}/p/${photo.slug}/`);
      if (photo.editorial.caption) {
        lines.push(`- Caption: ${photo.editorial.caption}`);
      }
      if (photo.editorial.location) {
        lines.push(`- Location: ${photo.editorial.location}`);
      }
      if (photo.editorial.year) {
        lines.push(`- Year: ${photo.editorial.year}`);
      }
      if (photo.editorial.tags.length > 0) {
        lines.push(`- Tags: ${photo.editorial.tags.join(", ")}`);
      }

      const techParts: string[] = [];
      if (photo.technical.camera) techParts.push(`Camera: ${photo.technical.camera}`);
      if (photo.technical.lens) techParts.push(`Lens: ${photo.technical.lens}`);
      if (photo.technical.focalLength) techParts.push(photo.technical.focalLength);
      if (photo.technical.aperture) techParts.push(photo.technical.aperture);
      if (photo.technical.shutterSpeed) techParts.push(photo.technical.shutterSpeed);
      if (photo.technical.iso) techParts.push(`ISO ${photo.technical.iso}`);
      if (photo.technical.capturedAt) techParts.push(`Captured: ${photo.technical.capturedAt}`);
      if (photo.technical.coordinates) techParts.push(`Coordinates: ${photo.technical.coordinates}`);

      if (techParts.length > 0) {
        lines.push(`- Technical: ${techParts.join(" · ")}`);
      }
      lines.push("");
    }
  }

  lines.push(
    "## Attribution & Rights",
    "",
    `All works © ${AUTHOR_NAME} (${MAIN_SITE_URL}). Presented for viewing only; please contact the author before reproducing or reusing any photograph.`,
    "",
  );

  return lines.join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderSitemapXml(
  siteUrl: string,
  photographs: readonly Photograph[],
): string {
  const base = siteUrl.replace(/\/+$/, "");
  const ordered = arrangePhotographs(photographs, "curated");
  const groups = groupBySeries(ordered);

  const urls: Array<{ loc: string; priority: string }> = [
    { loc: `${base}/`, priority: "1.0" },
    { loc: `${base}/gallery/`, priority: "0.9" },
    { loc: `${base}/diptych/`, priority: "0.7" },
    ...groups.map((g) => ({
      loc: `${base}/series/${slugifySeries(g.name)}/`,
      priority: "0.8",
    })),
    ...ordered.map((p) => ({
      loc: `${base}/p/${p.slug}/`,
      priority: "0.7",
    })),
  ];

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <priority>${u.priority}</priority>\n  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
