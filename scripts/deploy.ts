import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

// Local deployments can use Wrangler login. GitHub Actions needs both secrets.
if (process.env.GITHUB_ACTIONS === "true") {
  const missing = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"].filter(
    (name) => !process.env[name]?.trim(),
  );
  if (missing.length) {
    throw new Error(
      `Missing GitHub Actions secrets: ${missing.join(", ")}. ` +
      "Set them under Settings → Secrets and variables → Actions → Repository secrets.",
    );
  }
}

const CDN_URL = process.env.PUBLIC_PHOTOS_CDN_URL ?? "/media";
const isWin = process.platform === "win32";
const npmBin = isWin ? "npm.cmd" : "npm";
const npxBin = isWin ? "npx.cmd" : "npx";
const env = { ...process.env, PUBLIC_PHOTOS_CDN_URL: CDN_URL };

// 1. Clean build with edge-gated /media URLs (opaque hashed filenames)
await fs.rm(path.resolve("dist"), { recursive: true, force: true });
await fs.rm(path.resolve("public/photos"), { recursive: true, force: true });
execFileSync(npmBin, ["run", "build"], { stdio: "inherit", env, shell: isWin });

// 2. Upload any new opaque AVIF/WebP derivatives to private Cloudflare R2
execFileSync(npmBin, ["run", "sync:r2"], { stdio: "inherit", env, shell: isWin });

// 3. Keep Workers static asset bundle lean (photos served via Worker /media/* from R2)
await fs.rm(path.resolve("dist/photos"), { recursive: true, force: true });

// 4. Deploy Worker + static assets to Cloudflare (art.dcesares.dev)
execFileSync(npxBin, ["--yes", "wrangler", "deploy"], {
  stdio: "inherit",
  env,
  shell: isWin,
});
