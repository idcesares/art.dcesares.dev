import type { APIRoute } from "astro";
import { arrangePhotographs } from "../lib/arrangements";
import { loadPhotographCatalog } from "../lib/catalog";
import { buildSearchIndex, collectUniqueTags } from "../lib/search";

export const GET: APIRoute = async () => {
  const catalog = arrangePhotographs(await loadPhotographCatalog(), "curated");
  const items = buildSearchIndex(catalog);
  const tags = collectUniqueTags(items);

  return new Response(JSON.stringify({ items, tags }), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
