import type { APIRoute } from "astro";
import { loadPhotographCatalog } from "../lib/catalog";
import { renderSitemapXml, SITE_URL } from "../lib/seo";

export const GET: APIRoute = async ({ site }) => {
  const catalog = await loadPhotographCatalog();
  const body = renderSitemapXml(site?.toString() ?? SITE_URL, catalog);
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
