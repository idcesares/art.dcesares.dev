import { arrangePhotographs, groupBySeries } from "./arrangements";
import type { Photograph } from "./types";

export const SITE_URL = "https://art.dcesares.dev";
export const MAIN_SITE_URL = "https://dcesares.dev";
export const DESIGN_SYSTEM_URL = "https://membrane-palette.dcesares.dev";
export const AUTHOR_NAME = "Isaac D'Césares";
export const AUTHOR_MOTTO = "researcher, educator, and developer";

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

function buildPersonEntity() {
  return {
    "@type": "Person",
    "@id": `${MAIN_SITE_URL}/#person`,
    name: AUTHOR_NAME,
    description: `${AUTHOR_NAME} — ${AUTHOR_MOTTO}.`,
    url: MAIN_SITE_URL,
    sameAs: [MAIN_SITE_URL, "https://github.com/idcesares"],
  };
}

export function buildWebsiteJsonLd(
  siteUrl: string,
  photographs: readonly Photograph[],
) {
  const base = siteUrl.replace(/\/+$/, "");
  const ordered = arrangePhotographs(photographs, "curated");
  const cover = ordered[0];

  return {
    "@context": "https://schema.org",
    "@graph": [
      buildPersonEntity(),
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
        "@id": `${base}/#gallery`,
        name: "art.dcesares.dev — Photography",
        url: `${base}/`,
        description: `Exploratory photography showcase by ${AUTHOR_NAME}, ${AUTHOR_MOTTO}.`,
        creator: { "@id": `${MAIN_SITE_URL}/#person` },
        ...(cover
          ? { image: resolveAbsoluteUrl(base, cover.image.fallbackSrc) }
          : {}),
        numberOfItems: ordered.length,
      },
    ],
  };
}

export function buildPhotographJsonLd(siteUrl: string, photo: Photograph) {
  const base = siteUrl.replace(/\/+$/, "");
  const pageUrl = `${base}/p/${photo.slug}`;
  const imageUrl = resolveAbsoluteUrl(base, photo.image.fallbackSrc);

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
    contentUrl: imageUrl,
    image: imageUrl,
    width: photo.image.width,
    height: photo.image.height,
    creator: buildPersonEntity(),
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
) {
  const base = siteUrl.replace(/\/+$/, "");
  const url = `${base}/series/${seriesSlug}`;
  const cover = photographs[0];

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#series`,
    name: `${seriesName} — Photography Series`,
    url,
    description: `${photographs.length} photographs in the ${seriesName} series by ${AUTHOR_NAME} (${AUTHOR_MOTTO}).`,
    isPartOf: { "@id": `${base}/#website` },
    creator: buildPersonEntity(),
    ...(cover
      ? { image: resolveAbsoluteUrl(base, cover.image.fallbackSrc) }
      : {}),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: photographs.length,
      itemListElement: photographs.map((p, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${base}/p/${p.slug}`,
        name: p.editorial.title,
      })),
    },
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
    `- Main website: [${MAIN_SITE_URL}](${MAIN_SITE_URL})`,
    `- Author: ${AUTHOR_NAME} (${AUTHOR_MOTTO})`,
    `- Design system: [The Membrane Palette](${DESIGN_SYSTEM_URL})`,
    `- Complete machine-readable catalog: [llms-full.txt](${base}/llms-full.txt)`,
    `- Sitemap: [sitemap.xml](${base}/sitemap.xml)`,
    "",
    "## Series",
    "",
  ];

  for (const group of groups) {
    const slug = slugifySeries(group.name);
    lines.push(
      `- [${group.name}](${base}/series/${slug}): ${group.photographs.length} ${group.photographs.length === 1 ? "photograph" : "photographs"}`,
    );
  }

  lines.push("", "## Photographs", "");
  for (const photo of ordered) {
    const context = [photo.editorial.location, photo.editorial.year]
      .filter(Boolean)
      .join(", ");
    const suffix = context ? ` — ${context}` : "";
    lines.push(`- [${photo.editorial.title}](${base}/p/${photo.slug})${suffix}`);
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
    `> Main site: ${MAIN_SITE_URL} | Design system: ${DESIGN_SYSTEM_URL} | Gallery: ${base}/`,
    "",
    `Total photographs: ${ordered.length} across ${groups.length} ${groups.length === 1 ? "series" : "series"}.`,
    "",
  ];

  for (const group of groups) {
    const seriesSlug = slugifySeries(group.name);
    lines.push(
      `## Series: ${group.name}`,
      "",
      `- URL: ${base}/series/${seriesSlug}`,
      `- Count: ${group.photographs.length}`,
      "",
    );

    for (const photo of group.photographs) {
      lines.push(`### ${photo.editorial.title}`, "");
      lines.push(`- URL: ${base}/p/${photo.slug}`);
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
    ...groups.map((g) => ({
      loc: `${base}/series/${slugifySeries(g.name)}`,
      priority: "0.8",
    })),
    ...ordered.map((p) => ({
      loc: `${base}/p/${p.slug}`,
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
