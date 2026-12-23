import { digest } from "../src/lib/masters.ts";
import { ensureObject, type Store } from "./storage.ts";

export type Release = {
  commit: string;
  objects: { key: string; sha256: string }[];
};

export async function verifyRelease(store: Store, release: Release) {
  if (!release.objects.length) throw new Error("Empty release");
  for (const { key, sha256 } of release.objects) {
    const data = await store.get(key);
    if (!data || digest(data) !== sha256)
      throw new Error("Remote media missing or corrupt: " + key);
  }
}

// The immutable receipt is the final write. Never delete earlier objects during release.
export async function publish(
  store: Store,
  commit: string,
  files: Map<string, Buffer>,
) {
  if (!files.size) throw new Error("Empty release");
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error("Invalid commit");
  const objects = [];
  for (const [key, data] of files) {
    const sha256 = digest(data);
    const match = /^(?:og-)?([a-f0-9]{16})\.(avif|webp)$/.exec(key);
    if (!match || !sha256.startsWith(match[1]))
      throw new Error("Invalid media key " + key);
    await ensureObject(store, key, data);
    objects.push({ key, sha256 });
  }
  const release = { commit, objects };
  const bytes = Buffer.from(JSON.stringify(release));
  await ensureObject(
    store,
    "releases/" + commit + "/" + digest(bytes) + ".json",
    bytes,
  );
  return release;
}
