import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { required } from "./storage.ts";

const buildOnly = process.argv.includes("--build-only");
if (!buildOnly) {
  if (
    process.env.GITHUB_REF !== "refs/heads/main" ||
    !["push", "workflow_dispatch"].includes(process.env.GITHUB_EVENT_NAME ?? "")
  )
    throw new Error("Use the protected main deployment workflow");
  required("CLOUDFLARE_API_TOKEN");
  required("CLOUDFLARE_ACCOUNT_ID");
  execFileSync("npm", ["run", "masters:pull"], { stdio: "inherit" });
}
await fs.rm("dist", { recursive: true, force: true });
await fs.rm("public/photos", { recursive: true, force: true });
execFileSync("npm", ["run", "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    GALLERY_STANDINS: "0",
    PUBLIC_PHOTOS_CDN_URL: "/media",
  },
});
await fs.rm("dist/photos", { recursive: true, force: true });
if (!buildOnly) {
  execFileSync("npm", ["run", "sync:r2"], { stdio: "inherit" });
  execFileSync("node_modules/.bin/wrangler", ["deploy"], { stdio: "inherit" });
}
