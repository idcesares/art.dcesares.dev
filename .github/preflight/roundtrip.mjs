import { chunkTest } from './chunk-test.mjs';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { fetchMaster, r2 } from '../scripts/storage.ts';
import { digest, masterName, readMaster } from '../src/lib/masters.ts';

let phase = 'configuration';
function check(condition) {
  if (!condition) throw new Error('Check failed');
}

async function run() {
  const bucket = 'art-dcesares-gallery-test';
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  check(process.env.MASTER_BUCKET === bucket && /^[a-f0-9]{32}$/.test(account));
  const store = r2('MASTER');
  const s3 = new S3Client({
    endpoint: 'https://' + account + '.r2.cloudflarestorage.com',
    region: 'auto',
    credentials: {
      accessKeyId: process.env.MASTER_ACCESS_KEY_ID,
      secretAccessKey: process.env.MASTER_SECRET_ACCESS_KEY,
    },
  });
  const receipt = JSON.parse(await readFile('.gallery/result.json', 'utf8'));
  check(receipt.changes.length === 1 && receipt.changes[0].slug === 'test-frame');
  const id = receipt.changes[0].after.master;
  const key = masterName(id);
  const expected = await readMaster(id);
  const apply = () => JSON.parse(execFileSync(process.execPath,
    ['scripts/gallery.ts','apply','--approve',receipt.digest,'--remote'],
    {stdio:'pipe',encoding:'utf8'}));
  phase = 'check key absent';
  check((await store.get(key)) === undefined);
  try {
    phase = 'approved synthetic apply';
    check(apply().status === 'applied');
    phase = 'read-back';
    const first = await fetchMaster(store, id);
    check(expected.equals(first) && digest(first) === id);
    console.log('PASS synthetic R2 bytes and SHA-256', first.length, id);
    phase = 'repeat apply';
    check(apply().status === 'unchanged');
    check(expected.equals(await fetchMaster(store, id)));
    console.log('PASS idempotent retry and fresh read');
    phase='chunked master hydration';
    await chunkTest(store,s3,bucket);
  } catch {
    console.log('FAIL storage phase', phase);
    process.exitCode = 1;
  } finally {
    phase = 'verified cleanup';
    const current = await store.get(key);
    if (current !== undefined) {
      check(expected.equals(current) && digest(current) === id);
      await s3.send(new DeleteObjectCommand({Bucket:bucket, Key:key}));
    }
    check((await store.get(key)) === undefined);
    console.log('PASS synthetic key absent after cleanup');
    s3.destroy();
  }
}

// Suppress raw SDK and child-process errors, including headers and endpoints.
run().catch(error => {
  const status = error?.$metadata?.httpStatusCode;
  console.log('FAIL', phase, Number.isInteger(status) ? status : 'check');
  process.exitCode = 1;
});
