import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const CDN_URL =
  process.env.PUBLIC_PHOTOS_CDN_URL ?? "https://photos.dcesares.dev";
const isWin = process.platform === "win32";
const npmBin = isWin ? "npm.cmd" : "npm";
const npxBin = isWin ? "npx.cmd" : "npx";
const env = { ...process.env, PUBLIC_PHOTOS_CDN_URL: CDN_URL };

// 1. Clean build with R2 CDN URLs
await fs.rm(path.resolve("dist"), { recursive: true, force: true });
execFileSync(npmBin, ["run", "build"], { stdio: "inherit", env, shell: isWin });

// 2. Upload any new AVIF/WebP derivatives to Cloudflare R2
execFileSync(npmBin, ["run", "sync:r2"], { stdio: "inherit", env, shell: isWin });

// 3. Keep Workers static asset bundle lean (photos served from R2 CDN)
await fs.rm(path.resolve("dist/photos"), { recursive: true, force: true });

// 4. Deploy static assets to Cloudflare Workers (art.dcesares.dev)
execFileSync(npxBin, ["--yes", "wrangler", "deploy"], {
  stdio: "inherit",
  env,
  shell: isWin,
});
