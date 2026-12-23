import { entries, cacheMasters, validateCatalog } from "./gallery-plan.ts";
import { fetchMaster, r2 } from "./storage.ts";
import { buffer } from "node:stream/consumers";
import { digest } from "../src/lib/masters.ts";
process.umask(0o077);
const all = await entries();
validateCatalog(all);
if (process.argv.includes("--check")) process.exit(0);
const ids = new Set(
  [...all.values()].flatMap((e) => (e.master ? [e.master] : [])),
);
if (process.argv[2] === "--ids") {
  console.log(JSON.stringify([...ids]));
} else if (process.argv[2] === "--cache") {
  const id = process.argv[3];
  if (!ids.has(id)) throw new Error("Unknown catalog master");
  const bytes = await buffer(process.stdin);
  if (digest(bytes) !== id) throw new Error("Corrupt master");
  await cacheMasters(new Map([[id, bytes]]));
} else if (ids.size) {
  const store = r2("MASTER");
  for (const id of ids)
    await cacheMasters(new Map([[id, await fetchMaster(store, id)]]));
}
if (!process.argv[2]) console.log("Verified private masters:", ids.size);
