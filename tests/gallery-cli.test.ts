import { it, expect } from "vitest";
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { parse } from "yaml";

it("pins the private preview to bytes, metadata and revision, then applies once", async () => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "gallery-test-"));
  const run = (...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [path.resolve("scripts/gallery.ts"), ...args],
        { cwd, encoding: "utf8", stdio: "pipe" },
      ),
    );
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" });
  const write = (file: string, data: string | Buffer) =>
    fs.writeFile(path.join(cwd, file), data);
  const catalog = "src/content/photographs/";
  try {
    for (const d of [catalog, "inbox", ".gallery"])
      await fs.mkdir(path.join(cwd, d), { recursive: true });
    git("init", "-b", "feature");
    await write(".gitignore", ".gallery/\ninbox/\n");
    await write(
      "package.json",
      JSON.stringify({ scripts: { build: "node src/build.cjs" } }),
    );
    await write(
      "src/build.cjs",
      "require('fs').mkdirSync('dist');require('fs').writeFileSync('dist/index.html','OK')",
    );
    const photo = (color: string, width = 80) =>
      sharp({ create: { width, height: 60, channels: 3, background: color } })
        .jpeg()
        .toBuffer();
    await write(catalog + "kept.jpg", await photo("gray"));
    await write(
      catalog + "kept.yaml",
      "title: Kept\nfilename: kept.jpg\nseries: Saúde\ncuratedOrder: 1\n",
    );
    const commit = () => {
      git("add", ".");
      git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "commit",
        "-m",
        "fixture",
      );
    };
    commit();
    await write("inbox/private.jpg", await photo("blue", 1300));
    await write("inbox/notes.md", "Confidential notes");
    const item = {
      slug: "new-print",
      file: "private.jpg",
      fields: { title: "Blue", series: "New" },
      provenance: { title: "visual", series: "author" },
    };
    const propose = (change: object) =>
      write(
        ".gallery/proposal.json",
        JSON.stringify({ version: 1, changes: [change] }),
      );
    await propose({ ...item, slug: "kept" });
    expect(() => run("plan")).toThrow(/replace/);
    await propose({ ...item, fields: { title: "Blue", series: "Saude" } });
    expect(() => run("plan")).toThrow(/Series/);
    await propose(item);
    const { digest } = run("plan");
    expect(() => run("apply", "--approve", digest)).toThrow(/preview/i);
    expect(run("preview").digest).toBe(digest);
    const batch = run("stage", "--approve", digest);
    expect(batch.digest).toBe(digest);
    expect(batch.masters).toEqual([
      {
        id: run("plan").changes[0].after.master,
        bytes: expect.any(Number),
      },
    ]);
    await expect(
      fs.access(path.join(cwd, catalog + "new-print.yaml")),
    ).rejects.toThrow();
    await write("inbox/private.jpg", await photo("red", 1300));
    expect(() => run("stage", "--approve", digest)).toThrow(/stale/i);
    expect(() => run("apply", "--approve", digest)).toThrow(/stale/i);
    await write("inbox/private.jpg", await photo("blue", 1300));
    await propose({ ...item, fields: { title: "Red", series: "New" } });
    expect(() => run("apply", "--approve", digest)).toThrow(/stale/i);
    await propose(item);
    await write("another.txt", "revision");
    commit();
    expect(() => run("apply", "--approve", digest)).toThrow(/stale/i);
    const approved = run("preview").digest;
    await write("inbox/notes.md", "changed");
    expect(() => run("apply", "--approve", approved)).toThrow(/stale/i);
    await write("inbox/notes.md", "Confidential notes");
    expect(run("apply", "--approve", approved).status).toBe("applied");
    expect(run("apply", "--approve", approved).status).toBe("unchanged");
    expect(() => run("stage", "--approve", approved)).toThrow(/clean/i);
    const yaml = await fs.readFile(
      path.join(cwd, catalog + "new-print.yaml"),
      "utf8",
    );
    expect(yaml).not.toMatch(/private|Confidential|author|visual/);
    expect(parse(yaml)).toMatchObject({
      title: "Blue",
      master: expect.stringMatching(/^[a-f0-9]{64}$/),
      curatedOrder: 2,
    });
    const hydrate = (id: string, input: Buffer) =>
      execFileSync(
        process.execPath,
        [path.resolve("scripts/hydrate.ts"), "--cache", id],
        { cwd, input, stdio: "pipe" },
      );
    const masterId = parse(yaml).master;
    const masterFile = path.join(cwd, ".gallery/masters", masterId + ".png");
    const original = await fs.readFile(masterFile);
    await fs.unlink(masterFile);
    expect(() => hydrate(masterId, Buffer.from("invalid"))).toThrow(/corrupt/i);
    expect(() => hydrate("0".repeat(64), original)).toThrow(/unknown/i);
    await expect(fs.access(masterFile)).rejects.toThrow();
    const bridge = (input: string) =>
      execFileSync(
        process.execPath,
        [path.resolve("scripts/hydrate.ts"), "--bridge", masterId],
        { cwd, input, encoding: "utf8", stdio: "pipe" },
      );
    expect(() => bridge("-\nYQ==\n")).toThrow(/digest/i);
    await expect(fs.access(masterFile)).rejects.toThrow();
    expect(bridge("-\n" + original.toString("base64") + "\n")).toBe(
      masterId + ".v1.manifest\n" + masterId + ".png\n",
    );
    expect((await fs.readFile(masterFile)).equals(original)).toBe(true);
    hydrate(masterId, original);
    expect((await fs.readFile(masterFile)).equals(original)).toBe(true);
    commit();
    await propose({ ...item, slug: "second" });
    expect(() => run("plan")).toThrow(/duplicate/i);
    await propose({
      slug: "new-print",
      fields: { series: "Updated" },
      provenance: { series: "author" },
    });
    expect(run("plan").changes[0].after.title).toBe("Blue");
    const update = run("preview").digest;
    expect(run("apply", "--approve", update, "--remote").status).toBe(
      "applied",
    );
    expect(run("apply", "--approve", update, "--remote").status).toBe(
      "unchanged",
    );
    commit();
    await propose({
      ...item,
      slug: "kept",
      replace: true,
      file: "kept.jpg",
      fields: {},
      provenance: {},
    });
    await write("inbox/kept.jpg", await photo("red"));
    const proposed = run("plan").changes[0];
    expect(proposed.source.classification).toMatchObject({
      status: "conflict",
      matchedSlug: "kept",
      reason: "not-higher-quality",
    });
    expect(proposed.after).toMatchObject({
      title: "Kept",
      series: "Saúde",
      curatedOrder: 1,
    });
    expect(proposed.warnings.join(" ")).toMatch(/resolution/);
    await propose({
      slug: "new-print",
      fields: { series: null },
      provenance: { series: "author" },
    });
    expect(run("plan").changes[0].after.series).toBeUndefined();
  } finally {
    await fs.rm(cwd, { recursive: true });
  }
}, 30000);
