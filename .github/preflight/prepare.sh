set -euo pipefail
umask 077
mkdir trial
git -C app archive HEAD -- package.json astro.config.mjs tsconfig.json src scripts .gitignore inbox/README.md ':!src/content/photographs/*' | tar -x -C trial
mkdir -p trial/src/content/photographs trial/.gallery
cp app/src/content/photographs/README.md trial/src/content/photographs/
ln -s "$PWD/app/node_modules" trial/node_modules
cp harness/.github/preflight/{roundtrip,chunk-test}.mjs trial/.gallery/
cd trial
git init -qb rehearsal
echo /node_modules >> .git/info/exclude
git add package.json astro.config.mjs tsconfig.json src scripts .gitignore inbox/README.md
git -c user.name=Rehearsal -c user.email=rehearsal@agents.invalid commit -qm 'Synthetic-only local harness'
node --input-type=module <<'JS'
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
// Independent, high-entropy pixels make the normalized master unique per run.
await sharp({create:{width:1800,height:1000,channels:3,background:'#168685'}})
  .composite([{input:randomBytes(64*64*3),raw:{width:64,height:64,channels:3}}])
  .withExif({IFD0:{Model:'PRIVATE-CANARY'}}).withMetadata({orientation:6})
  .jpeg().toFile('inbox/fixture.jpg');
await writeFile('inbox/notes.md','SYNTHETIC-PRIVATE-NOTE');
await writeFile('.gallery/proposal.json',JSON.stringify({version:1,changes:[{
  slug:'test-frame',file:'fixture.jpg',fields:{title:'Test Frame',series:'Synthetic Test'},
  provenance:{title:'suggestion',series:'suggestion'}
}]}));
JS
npm run --silent gallery -- plan > .gallery/plan.json
npm run --silent gallery -- preview > .gallery/result.json 2> .gallery/build.log
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {readFile,readdir,access} from 'node:fs/promises';
import sharp from 'sharp';
import {readMaster} from './src/lib/masters.ts';
const plan=JSON.parse(await readFile('.gallery/plan.json','utf8'));
const preview=JSON.parse(await readFile('.gallery/result.json','utf8'));
assert.equal(plan.digest,preview.digest);
assert.equal(plan.changes.length,1);
const info=await sharp(await readMaster(plan.changes[0].after.master)).metadata();
assert.deepEqual([info.width,info.height,!!info.exif],[1000,1800,false]);
await access(preview.directory+'/p/test-frame/index.html');
await access(preview.directory+'/series/synthetic-test/index.html');
for(const file of await readdir(preview.directory,{recursive:true,withFileTypes:true})){
  if(!file.isFile())continue;
  const bytes=await readFile(file.parentPath+'/'+file.name);
  for(const marker of ['PRIVATE-CANARY','SYNTHETIC-PRIVATE-NOTE','fixture.jpg'])
    assert(!bytes.includes(marker));
}
console.log('PASS synthetic plan, preview build, orientation and metadata checks');
JS
