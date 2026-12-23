import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { publish } from "./release.ts";
import { r2 } from "./storage.ts";

const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const keys = new Set<string>();
for (const file of await fs.readdir("dist", { recursive: true })) {
  if (!/\.(html|json|txt|xml)$/.test(file)) continue;
  const body = await fs.readFile(path.join("dist", file), "utf8");
  for (const match of body.matchAll(
    /\/media\/(og\/)?([a-f0-9]{16}\.(?:avif|webp))/g,
  ))
    keys.add((match[1] ? "og-" : "") + match[2]);
}
const files = new Map<string, Buffer>();
for (const name of [...keys].sort())
  files.set(name, await fs.readFile(path.join("public/photos", name)));
const release = await publish(r2("MEDIA"), commit, files);
await fs.mkdir(".gallery", { recursive: true });
await fs.writeFile(".gallery/release.json", JSON.stringify(release, null, 2));
console.log("Verified delivery media:", files.size);
