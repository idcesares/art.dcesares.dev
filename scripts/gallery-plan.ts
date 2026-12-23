import fs from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { digest, normalizeMaster, masterName } from "../src/lib/masters.ts";
import { scanInbox } from "../src/lib/inbox-scanner.ts";
import {
  photograph,
  editorial,
  slug,
  type Entry,
} from "../src/lib/photograph-schema.ts";
import { slugifySeries } from "../src/lib/series-slug.ts";

export const catalog = "src/content/photographs";
const request = z
  .object({
    version: z.literal(1),
    changes: z
      .array(
        z
          .object({
            slug,
            file: z.string().optional(),
            replace: z.boolean().default(false),
            fields: editorial.partial().extend({
              series: editorial.shape.series.nullable(),
              caption: editorial.shape.caption.nullable(),
              location: editorial.shape.location.nullable(),
              year: editorial.shape.year.nullable(),
              technicalOverrides: editorial.shape.technicalOverrides.nullable(),
            }),
            provenance: z.record(
              z.enum(["author", "visual", "exif", "suggestion"]),
            ),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export async function entries() {
  const result = new Map<string, Entry>();
  for (const file of (await fs.readdir(catalog)).sort()) {
    if (!file.endsWith(".yaml")) continue;
    const key = slug.parse(file.slice(0, -5));
    result.set(
      key,
      photograph.parse(
        parse(await fs.readFile(path.join(catalog, file), "utf8")),
      ),
    );
  }
  return result;
}

export function validateCatalog(all: Map<string, Entry>) {
  const routes = new Map<string, string>();
  const orders = new Set<number>();
  for (const entry of all.values()) {
    if (entry.curatedOrder) {
      if (orders.has(entry.curatedOrder))
        throw new Error("Duplicate curatedOrder");
      orders.add(entry.curatedOrder);
    }
    if (!entry.series) continue;
    const route = slugifySeries(entry.series);
    if (
      !route ||
      route === "unseriesed" ||
      (routes.has(route) && routes.get(route) !== entry.series)
    )
      throw new Error("Invalid or colliding Series route");
    routes.set(route, entry.series);
  }
}

export async function propose(head: string) {
  const proposal = request.parse(
    JSON.parse(await fs.readFile(".gallery/proposal.json", "utf8")),
  );
  const all = await entries();
  const report = await scanInbox("inbox", catalog);
  let next = report.catalog.nextCuratedOrder;
  const changes = [];
  const seen = new Set<string>();
  const masters = new Map<string, Buffer>();
  const known = new Set([...all.values()].map((e) => e.master));
  for (const change of proposal.changes) {
    const { slug: key, file, replace, fields, provenance } = change;
    if (seen.has(key)) throw new Error("Repeated target slug");
    seen.add(key);
    const before = all.get(key);
    if (file && before && !replace)
      throw new Error("Existing slug requires explicit replace");
    if (replace && (!file || !before))
      throw new Error("Invalid replacement target");
    if (!before && !file) throw new Error("Missing Photograph source");
    for (const field of Object.keys(fields)) {
      if (!Object.hasOwn(provenance, field))
        throw new Error("Missing field provenance: " + field);
    }
    const data = { ...before, ...fields };
    for (const key of Object.keys(data) as (keyof typeof data)[])
      if (data[key] === null) delete data[key];
    const warnings: string[] = [];
    let source;
    if (file) {
      const item = report.items.find((i) => i.relativePath === file);
      if (!item) throw new Error("Missing or unsupported Inbox file");
      if (item.classification.status === "duplicate")
        throw new Error("Duplicate Inbox file");
      const bytes = await fs.readFile(item.absolutePath);
      if (digest(bytes) !== item.sha256)
        throw new Error("Inbox changed during scan");
      const master = await normalizeMaster(bytes);
      const id = digest(master);
      if (known.has(id)) throw new Error("Duplicate master");
      known.add(id);
      masters.set(id, master);
      delete data.filename;
      data.master = id;
      if (!before && !data.curatedOrder) data.curatedOrder = next++;
      if (Math.max(item.width, item.height) <= 1200)
        warnings.push("Low resolution");
      if (!Object.keys(item.technical).length) warnings.push("No EXIF");
      if (item.technical.coordinates) warnings.push("GPS removed");
      if (before)
        warnings.push("Replaces existing media. Verify identity and quality.");
      if (item.classification.status !== "new") {
        const match = item.classification;
        warnings.push(
          "File matches " +
            match.matchedSlug +
            " (" +
            match.status +
            ", " +
            match.reason +
            "). Confirm the target.",
        );
      }
      source = {
        classification: item.classification,
        sha256: item.sha256,
        width: item.width,
        height: item.height,
        bytes: item.bytes,
        context: digest(JSON.stringify(item.contextNotes)),
      };
    }
    const after = photograph.parse(data);
    if (
      before?.series &&
      slugifySeries(before.series) === "saude-rio-de-janeiro" &&
      before.series !== after.series
    )
      throw new Error("Protect the existing Saúde opening and book");
    all.set(key, after);
    changes.push({ slug: key, before, after, source, warnings, provenance });
  }
  validateCatalog(all);
  const plan = {
    version: 1,
    head,
    proposal: digest(JSON.stringify(proposal)),
    changes,
    unsupported: report.unsupported,
  };
  return { plan, digest: digest(JSON.stringify(plan)), masters };
}

export async function cacheMasters(masters: Map<string, Buffer>) {
  await fs.mkdir(".gallery/masters", { recursive: true });
  for (const [id, bytes] of masters)
    await fs.writeFile(path.join(".gallery/masters", masterName(id)), bytes);
}
