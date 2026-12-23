import { entries, cacheMasters, validateCatalog } from "./gallery-plan.ts";
import { fetchMaster, r2 } from "./storage.ts";
process.umask(0o077);
const all = await entries();
validateCatalog(all);
if (process.argv.includes("--check")) process.exit(0);
const ids = new Set(
  [...all.values()].flatMap((e) => (e.master ? [e.master] : [])),
);
if (ids.size) {
  const store = r2("MASTER");
  for (const id of ids)
    await cacheMasters(new Map([[id, await fetchMaster(store, id)]]));
}
console.log("Verified private masters:", ids.size);
