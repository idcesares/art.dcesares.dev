import { it, expect } from "vitest";
import { digest } from "../src/lib/masters";
import { ensureObject, fetchMaster, type Store } from "../scripts/storage";
import { publish, verifyRelease } from "../scripts/release";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

function bucket() {
  const saved = new Map<string, Buffer>();
  const store: Store = {
    async get(key) {
      return saved.get(key);
    },
    async create(key, data) {
      if (saved.has(key)) throw Error("exists");
      saved.set(key, data);
    },
  };
  return { store, saved };
}
it("rejects missing and corrupt masters, idempotently stores approved bytes", async () => {
  const { store, saved } = bucket();
  const bytes = Buffer.from("normalized");
  const id = digest(bytes);
  await expect(fetchMaster(store, id)).rejects.toThrow(/missing/i);
  await ensureObject(store, id + ".png", bytes);
  await ensureObject(store, id + ".png", bytes);
  expect(await fetchMaster(store, id)).toEqual(bytes);
  saved.set(id + ".png", Buffer.from("different"));
  await expect(fetchMaster(store, id)).rejects.toThrow(/digest/);
  await expect(ensureObject(store, id + ".png", bytes)).rejects.toThrow(
    /mismatch/,
  );
});
it("keeps the last usable manifest across interruption, retry and rollback", async () => {
  const { store, saved } = bucket();
  const a = Buffer.from("first");
  const b = Buffer.from("next");
  const files = (bytes: Buffer) =>
    new Map([[digest(bytes).slice(0, 16) + ".webp", bytes]]);
  const old = await publish(store, "a".repeat(40), files(a));
  const broken: Store = {
    ...store,
    async create() {
      throw Error("offline");
    },
  };
  await expect(publish(broken, "b".repeat(40), files(b))).rejects.toThrow(
    /offline/,
  );
  await verifyRelease(store, old);
  const next = await publish(store, "b".repeat(40), files(b));
  await verifyRelease(store, old);
  saved.delete([...files(b).keys()][0]);
  await expect(verifyRelease(store, next)).rejects.toThrow(/missing/);
  await publish(store, "b".repeat(40), files(b));
  await verifyRelease(store, next);
  await expect(publish(store, "c".repeat(40), new Map())).rejects.toThrow(
    /empty/i,
  );
});
it("builds PRs without secrets and deploys protected main only", () => {
  const { jobs } = parse(readFileSync(".github/workflows/deploy.yml", "utf8"));
  expect(JSON.stringify(jobs.verify)).not.toContain("secrets.");
  expect(JSON.stringify(jobs.verify)).toContain("GALLERY_STANDINS");
  expect(jobs.deploy.if).toContain("github.ref == 'refs/heads/main'");
  expect(jobs.deploy.environment).toBe("production");
});
