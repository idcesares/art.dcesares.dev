import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { digest, normalizeMaster, readMaster } from "../src/lib/masters.ts";
import { layout, partSize } from "../scripts/master-layout.ts";
import { fetchMaster, ensureMaster } from "../scripts/storage.ts";

function check(condition) {
  if (!condition) throw Error("Chunk rehearsal failed");
}

export async function chunkTest(store, s3, bucket) {
  check(bucket === "art-dcesares-gallery-test");
  const photo = await sharp(randomBytes(1400 * 1000 * 3), {
    raw: { width: 1400, height: 1000, channels: 3 },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const expected = await normalizeMaster(photo);
  const id = digest(expected);
  const plan = layout(id, expected);
  check(plan && expected.length > 3_000_000);
  const keys = new Map();
  for (const [i, part] of plan.parts.entries()) {
    keys.set(
      part + ".part",
      expected.subarray(i * partSize, (i + 1) * partSize),
    );
  }
  keys.set(id + ".v1.manifest", Buffer.from(plan.encoded, "base64"));
  const created = [];
  try {
    check(!(await store.get(id + ".png")));
    await ensureMaster(
      {
        get: store.get,
        async create(Key, Body) {
          check(keys.get(Key)?.equals(Body));
          await s3.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key,
              Body,
              ContentType: "application/octet-stream",
              IfNoneMatch: "*",
            }),
          );
          created.push(Key);
        },
      },
      id,
      expected,
    );
    check(
      created.length === keys.size && created.at(-1) === id + ".v1.manifest",
    );
    check((await fetchMaster(store, id)).equals(expected));
    await ensureMaster(
      {
        get: store.get,
        async create() {
          throw Error("duplicate");
        },
      },
      id,
      expected,
    );
    check(!(await store.get(id + ".png")));
    await writeFile(
      "src/content/photographs/large-test.yaml",
      "title: Large Test\nmaster: " + id + "\ncuratedOrder: 2\n",
      { flag: "wx" },
    );
    execFileSync(process.execPath, ["scripts/hydrate.ts"], { stdio: "pipe" });
    const hydrated = await readMaster(id);
    const info = await sharp(hydrated).metadata();
    check(
      hydrated.equals(expected) &&
        info.width === 1000 &&
        info.height === 1400 &&
        !info.exif,
    );
    console.log(
      "PASS chunked S3 hydration, exact bytes, orientation and no duplicate",
      expected.length,
      plan.parts.length,
    );
  } finally {
    let failed = false;
    for (const Key of created.reverse()) {
      try {
        check((await store.get(Key))?.equals(keys.get(Key)));
        await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key }));
        check(!(await store.get(Key)));
      } catch {
        failed = true;
      }
    }
    check(!failed);
    console.log(
      "PASS synthetic manifest and created parts absent after cleanup",
    );
  }
}
