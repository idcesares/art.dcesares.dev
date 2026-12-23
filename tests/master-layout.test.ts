import { expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { digest } from "../src/lib/masters.ts";
import { layout, parseManifest, partSize } from "../scripts/master-layout.ts";
import { fetchMaster } from "../scripts/storage.ts";

function fixture() {
  const data = randomBytes(3_200_004);
  const id = digest(data);
  const plan = layout(id, data)!;
  const manifest = Buffer.from(plan.encoded, "base64");
  const saved = new Map<string, Buffer>([[id + ".v1.manifest", manifest]]);
  plan.parts.forEach((hash, i) =>
    saved.set(hash + ".part", data.subarray(i * partSize, (i + 1) * partSize)),
  );
  const get = async (key: string) => saved.get(key);
  return { data, id, plan, manifest, saved, get };
}
it("round-trips exact bytes and keeps single-object compatibility", async () => {
  const { data, id, get } = fixture();
  expect((await fetchMaster({ get }, id)).equals(data)).toBe(true);
  const tiny = data.subarray(0, 99);
  expect(layout(digest(tiny), tiny)).toBeUndefined();
  expect(
    (
      await fetchMaster(
        { get: async (key) => (key === id + ".png" ? data : undefined) },
        id,
      )
    ).equals(data),
  ).toBe(true);
  expect(() => layout("a".repeat(64), data)).toThrow();
});
it("rejects noncanonical, oversized or unsafe manifests without arbitrary reads", async () => {
  const { manifest, id } = fixture();
  const row = JSON.parse(manifest.toString());
  for (const invalid of [
    { ...row, parts: ["../leak", ...row.parts.slice(1)] },
    { ...row, version: 2 },
    { ...row, bytes: 3_000_000 },
    { ...row, bytes: 480000001 },
    { ...row, id: "f".repeat(64) },
    { ...row, parts: row.parts.slice(1) },
    { ...row, key: "inbox/file" },
    { ...row, parts: Array(641).fill("0".repeat(64)) },
  ])
    expect(() =>
      parseManifest(id, Buffer.from(JSON.stringify(invalid))),
    ).toThrow();
  expect(() => parseManifest(id, Buffer.alloc(49153))).toThrow();
  expect(() =>
    parseManifest(id, Buffer.concat([manifest, Buffer.from(" ")])),
  ).toThrow();
  await expect(
    fetchMaster({ get: async () => manifest }, "../file"),
  ).rejects.toThrow();
});
it("fails closed on missing, corrupt, truncated or reordered parts and a bad final hash", async () => {
  const { id, plan, saved, manifest, get } = fixture();
  const key = plan.parts[0] + ".part";
  const initial = saved.get(key)!;
  saved.delete(key);
  await expect(fetchMaster({ get }, id)).rejects.toThrow(/part/i);
  for (const bad of [Buffer.alloc(partSize), initial.subarray(1)]) {
    saved.set(key, bad);
    await expect(fetchMaster({ get }, id)).rejects.toThrow(/part/i);
  }
  saved.set(key, initial);
  const row = JSON.parse(manifest.toString());
  [row.parts[0], row.parts[1]] = [row.parts[1], row.parts[0]];
  saved.set(id + ".v1.manifest", Buffer.from(JSON.stringify(row)));
  await expect(fetchMaster({ get }, id)).rejects.toThrow(/digest/i);
});

it("does not duplicate an existing chunked master with a full S3 upload", async () => {
  const { data, id, saved, get } = fixture();
  const { ensureMaster } = await import("../scripts/storage.ts");
  const store = {
    get,
    async create(key: string, data: Buffer) {
      saved.set(key, data);
    },
  };
  await ensureMaster(store, id, data);
  expect(saved.has(id + ".png")).toBe(false);
  saved.set(id + ".v1.manifest", Buffer.alloc(100));
  await expect(ensureMaster(store, id, data)).rejects.toThrow();
  expect(saved.has(id + ".png")).toBe(false);
});

it("resumes a pre-manifest interruption via S3 without adding a second representation", async () => {
  const { data, id, saved, get } = fixture();
  const { ensureMaster } = await import("../scripts/storage.ts");
  saved.delete(id + ".v1.manifest");
  const created: string[] = [];
  const store = {
    get,
    async create(key: string, data: Buffer) {
      created.push(key);
      saved.set(key, data);
    },
  };
  await ensureMaster(store, id, data);
  expect(created).toEqual([id + ".v1.manifest"]);
  expect((await fetchMaster(store, id)).equals(data)).toBe(true);
  saved.clear();
  saved.set(id + ".png", data);
  await ensureMaster(store, id, data);
  expect([...saved.keys()]).toEqual([id + ".png"]);
});
