import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { stringify } from "yaml";
import { cacheMasters, catalog, propose } from "./gallery-plan.ts";
import { ensureMaster, fetchMaster, r2 } from "./storage.ts";
import { digest } from "../src/lib/masters.ts";

import { layout } from "./master-layout.ts";
process.umask(0o077);
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).trimEnd();
const head = () => git("rev-parse", "HEAD");
const receipt = ".gallery/preview.json";
type Plan = Awaited<ReturnType<typeof propose>>["plan"];
const filename = (key: string) => path.join(catalog, key + ".yaml");

function requireClean() {
  if (git("status", "--porcelain", "--untracked-files=all"))
    throw new Error("Use a clean worktree. Approval may be stale.");
}

async function preview(plan: Plan, id: string) {
  const root = await fs.mkdtemp(".gallery/review-");
  for (const file of git("ls-files", "-z").split("\0").filter(Boolean)) {
    if (
      !/^(src\/|public\/|astro.config.mjs$|package.json$|tsconfig.json$)/.test(
        file,
      )
    )
      continue;
    const target = path.join(root, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(file, target);
  }
  await fs.symlink(
    path.resolve("node_modules"),
    path.join(root, "node_modules"),
    "dir",
  );
  await fs.mkdir(path.join(root, ".gallery"));
  await fs.symlink(
    path.resolve(".gallery/masters"),
    path.join(root, ".gallery/masters"),
    "dir",
  );
  for (const change of plan.changes)
    await fs.writeFile(
      path.join(root, filename(change.slug)),
      stringify(change.after),
    );
  execFileSync("npm", ["run", "build"], {
    cwd: root,
    stdio: ["ignore", 2, 2],
    env: {
      ...process.env,
      PUBLIC_PHOTOS_CDN_URL: "",
      GALLERY_STANDINS: "0",
      ASTRO_TELEMETRY_DISABLED: "1",
    },
  });
  const directory = path.resolve(root, "dist");
  await fs.access(path.join(directory, "index.html"));
  await fs.writeFile(receipt, JSON.stringify({ plan, id, directory }));
  return directory;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const remote = command === "apply" && args.at(-1) === "--remote";
  if (remote) args.pop();
  const approved = command === "apply" || command === "stage";
  if (
    (!approved && !["plan", "preview"].includes(command)) ||
    (approved
      ? args.length !== 2 ||
        args[0] !== "--approve" ||
        !/^[a-f0-9]{64}$/.test(args[1])
      : args.length)
  )
    throw new Error(
      "Usage: gallery plan | preview | stage --approve <digest> | apply --approve <preview digest> [--remote]",
    );
  const base = head();
  if (approved) {
    if (command === "stage") requireClean();
    const branch = git("branch", "--show-current");
    if (!branch || ["main", "master"].includes(branch))
      throw new Error("Use a dedicated feature branch");
    const saved = JSON.parse(
      await fs.readFile(receipt, "utf8").catch(() => {
        throw new Error("Run preview first");
      }),
    );
    if (
      saved.id !== args[1] ||
      saved.plan.head !== base ||
      digest(JSON.stringify(saved.plan)) !== args[1]
    )
      throw new Error("Stale or missing preview approval");
    const matches = await Promise.all(
      (saved.plan as Plan).changes.map(
        async (c) =>
          (await fs.readFile(filename(c.slug), "utf8").catch(() => null)) ===
          stringify(c.after),
      ),
    );
    if (command === "apply" && matches.every(Boolean)) {
      if (remote && saved.storage !== "r2")
        throw new Error(
          "Local-only edits cannot be published. Repeat in a clean branch.",
        );
      if (remote) {
        for (const change of (saved.plan as Plan).changes) {
          if (change.source && change.after.master)
            await fetchMaster(r2("MASTER"), change.after.master);
        }
      }
      return { status: "unchanged", digest: saved.id, storage: saved.storage };
    }
  }
  requireClean();
  const result = await propose(base);
  const { plan, digest: id, masters } = result;
  if (command === "plan") return { ...plan, digest: id };
  if (approved && id !== args[1])
    throw new Error("Stale approval. Review a new preview.");
  await cacheMasters(masters);
  if (command === "stage") {
    requireClean();
    if (head() !== base) throw new Error("Stale revision");
    return {
      digest: id,
      masters: [...masters].map(([id, bytes]) => ({
        id,
        bytes: bytes.length,
        layout: layout(id, bytes),
      })),
    };
  }
  if (command === "preview")
    return { ...plan, digest: id, directory: await preview(plan, id) };
  if (remote && masters.size) {
    const store = r2("MASTER");
    for (const [key, data] of masters) await ensureMaster(store, key, data);
  }
  requireClean();
  if (head() !== base) throw new Error("Stale revision");
  const prior = JSON.parse(await fs.readFile(receipt, "utf8"));
  if (prior.id !== id) throw new Error("Stale preview");
  const storage = remote ? "r2" : "local";
  await fs.writeFile(receipt, JSON.stringify({ ...prior, storage }));
  // Prepare the whole batch before changing any tracked file.
  const stage = await fs.mkdtemp(".gallery/apply-");
  for (const c of plan.changes)
    await fs.writeFile(path.join(stage, c.slug), stringify(c.after));
  requireClean();
  const written = [];
  try {
    for (const c of plan.changes) {
      const target = filename(c.slug);
      const backup = c.before ? await fs.readFile(target) : undefined;
      await fs.rename(path.join(stage, c.slug), target);
      written.push({ target, backup });
    }
  } catch (error) {
    for (const { target, backup } of written) {
      if (backup) await fs.writeFile(target, backup);
      else await fs.unlink(target);
    }
    throw error;
  }
  return {
    status: "applied",
    storage: remote ? "r2" : "local",
    digest: id,
    files: plan.changes.map((c) => filename(c.slug)),
  };
}

main()
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
