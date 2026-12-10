import type { APIRoute } from "astro";
import { loadPhotographCatalog } from "../lib/catalog";
import { renderLlmsFullTxt, SITE_URL } from "../lib/seo";

export const GET: APIRoute = async ({ site }) => {
  const catalog = await loadPhotographCatalog();
  const body = renderLlmsFullTxt(site?.toString() ?? SITE_URL, catalog);
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
