// Run pnpm exec tsx scripts/audio/roadshow.mjs ../hoofnyeet2 to import
// the original takes, their prompts and their existing mobile mixes.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LOCAL_FOLEY } from '../../lib/game/catalogue/escalation.ts';
import { arrivals } from '../../lib/game/data/fourth.ts';
import { RIVAL_SOUNDS } from '../../lib/game/data/roadshow.ts';

const source = process.argv[2];
if (!source) throw Error('Pass the root of the Fury checkout');
const manifest = 'public/audio/manifest.json';
const catalogue = JSON.parse(readFileSync(resolve(source, manifest), 'utf8'));
const data = JSON.parse(readFileSync(manifest, 'utf8'));
mkdirSync('assets/audio/fury', { recursive: true });
const newBosses = arrivals.map(({ id }) => LOCAL_FOLEY[id]);
for (const id of [...Object.values(RIVAL_SOUNDS), ...newBosses]) {
  const take = catalogue.artifacts.find((row) => row.id === id);
  if (
    take?.model !== 'eleven_text_to_sound_v2' ||
    take.channels !== 1 ||
    take.sampleRate !== 22050 ||
    take.kind !== 'sfx'
  )
    throw Error('Unknown recording ' + id);
  if (
    take.originalPath !== 'assets/audio/fury/' + id + '.mp3' ||
    take.path !== 'public/audio/' + id + '.mp3'
  )
    throw Error('Unexpected audio paths for ' + id);
  const print = readFileSync(resolve(source, take.path));
  const checksum = createHash('sha256').update(print).digest('hex');
  if (checksum !== take.sha256 || print.length !== take.bytes)
    throw Error('Changed recording ' + id);
  const row = data.artifacts.find((row) => row.id === id);
  if (row && row.originalPath !== take.originalPath)
    throw Error('Existing effect ' + id);
  const { sha256, ...details } = take;
  const record = {
    ...details,
    generationSuccess: true,
    loopCandidate: false,
    decodedContentDuration: take.duration,
    mix: {
      source: take.originalPath,
      recipe: 'scripts/audio/roadshow.mjs',
      sha256,
    },
  };
  copyFileSync(resolve(source, take.originalPath), take.originalPath);
  writeFileSync(take.path, print);
  if (row) Object.assign(row, record);
  else data.artifacts.push(record);
}
data.verification.count = data.artifacts.length;
data.totalBytes = data.artifacts.reduce((n, item) => n + item.bytes, 0);
data.verification.totalBytes = data.totalBytes;
writeFileSync(manifest, JSON.stringify(data, null, 2) + '\n');
