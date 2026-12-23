import { entries, cacheMasters, validateCatalog } from "./gallery-plan.ts";
import { fetchMaster, r2 } from "./storage.ts";
import { buffer } from "node:stream/consumers";
import { digest } from "../src/lib/masters.ts";
import { createInterface } from "node:readline";
import { singleLimit } from "./master-layout.ts";
process.umask(0o077);
const all = await entries();
validateCatalog(all);
if (process.argv.includes("--check")) process.exit(0);
const ids = new Set(
  [...all.values()].flatMap((e) => (e.master ? [e.master] : [])),
);
if (process.argv[2] === "--ids") {
  console.log(JSON.stringify([...ids]));
} else if (process.argv[2] === "--bridge") {
  const id = process.argv[3];
  if (!ids.has(id)) throw Error("Unknown catalog master");
  const input = createInterface({ input: process.stdin, terminal: false });
  const lines = input[Symbol.asyncIterator]();
  try {
    const data = await fetchMaster(
      {
        async get(key, limit = singleLimit) {
          console.log(key);
          const timer = setTimeout(() => input.close(), 120000);
          const line = await lines.next().finally(() => clearTimeout(timer));
          if (line.done) throw Error("Bridge input closed");
          if (line.value === "-") return undefined;
          if (line.value.length > 4 * Math.ceil(limit / 3))
            throw Error("Oversized bridge input");
          return Buffer.from(line.value, "base64");
        },
      },
      id,
    );
    await cacheMasters(new Map([[id, data]]));
  } finally {
    input.close();
    process.stdin.pause();
  }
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
