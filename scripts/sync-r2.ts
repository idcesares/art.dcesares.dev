import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const BUCKET_NAME = process.env.R2_BUCKET_NAME ?? "art-dcesares-photos";
const PHOTOS_DIR = path.resolve("public/photos");
const CACHE_FILE = path.resolve(".astro/r2-synced.json");
const force = process.argv.includes("--force");

const CONTENT_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".webp": "image/webp",
};

async function readSyncedCache(): Promise<Set<string>> {
  if (force) return new Set();
  try {
    const raw = await fs.readFile(CACHE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as string[];
    return new Set(parsed);
  } catch {
    return new Set();
  }
}

async function writeSyncedCache(synced: Set<string>): Promise<void> {
  await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
  await fs.writeFile(
    CACHE_FILE,
    JSON.stringify(Array.from(synced).sort(), null, 2),
    "utf-8",
  );
}

const files = (await fs.readdir(PHOTOS_DIR))
  .filter((f) => f.endsWith(".avif") || f.endsWith(".webp"))
  .sort();

if (files.length === 0) {
  console.log("No derivative files found in public/photos/. Run `npm run build` first.");
  process.exit(0);
}

const synced = await readSyncedCache();
const pending = files.filter((f) => !synced.has(f));

console.log(
  `R2 sync (${BUCKET_NAME}): ${pending.length} to upload, ${files.length - pending.length} already synced.`,
);

const isWin = process.platform === "win32";
const npxBin = isWin ? "npx.cmd" : "npx";

let uploaded = 0;
for (const file of pending) {
  const ext = path.extname(file).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";
  const filePath = path.join(PHOTOS_DIR, file);

  execFileSync(
    npxBin,
    [
      "--yes",
      "wrangler",
      "r2",
      "object",
      "put",
      `${BUCKET_NAME}/${file}`,
      "--file",
      filePath,
      "--content-type",
      contentType,
      "--cache-control",
      "public,max-age=31536000,immutable",
      "--remote",
    ],
    { stdio: "inherit", shell: isWin },
  );

  synced.add(file);
  uploaded++;
  await writeSyncedCache(synced);
}

console.log(`R2 sync complete: ${uploaded} uploaded, ${synced.size} total in cache.`);
