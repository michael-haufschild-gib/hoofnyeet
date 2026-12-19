import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import { LOCAL_FOLEY } from '../lib/game/catalogue/escalation';

interface Print {
  id: string;
  filename: string;
  channels: number;
  sampleRate: number;
  peakDBFS: number;
  bytes: number;
  mix?: { sha256: string; source: string };
}

void test('the soft physical landing and prop sounds retain their measured masters at phone size', () => {
  const read = (path: string) =>
    readFileSync(new URL('../' + path, import.meta.url));
  const ledger: { artifacts: Print[]; totalBytes: number } = JSON.parse(
    read('public/audio/manifest.json').toString(),
  );
  const extra = new Set([
    'motorboat',
    'donkey-punch',
    'hell-burp',
    'rattle-brain',
  ]);
  const contacts = new Set(['hide-scrape', 'meat-slap', 'gut-bomb']);
  let contact = 0;
  const signatures = new Set<string>(Object.values(LOCAL_FOLEY));
  const hatch = new Set(['boot-cluck', 'hen-riot']);
  let hatchBytes = 0;
  let signature = 0;
  let slurp = 0;
  let launch = 0;
  let added = 0;
  let mastered = 0;
  const names = new Set<string>();
  for (const p of ledger.artifacts) {
    if (!p.mix) continue;
    const bytes = read('public/audio/' + p.filename);
    assert.equal(
      p.mix.sha256,
      createHash('sha256').update(bytes).digest('hex'),
    );
    assert.equal(bytes.length, p.bytes);
    assert.equal(p.channels, 1);
    assert.equal(p.sampleRate, 22050);
    assert.equal(p.peakDBFS <= -4 && p.peakDBFS >= -18, true, p.id);
    names.add(p.id);
    if (p.id === 'mule-bell') launch += p.bytes;
    else if (p.id === 'last-straw') slurp += p.bytes;
    else if (hatch.has(p.id)) hatchBytes += p.bytes;
    else if (signatures.has(p.id)) {
      signature += p.bytes;
      assert.ok(p.bytes < 5 * 1024, p.id);
    } else if (contacts.has(p.id)) contact += p.bytes;
    else if (extra.has(p.id)) added += p.bytes;
    else mastered += p.bytes;
  }
  for (const id of [
    'ring',
    'equip',
    'squish',
    'coin',
    'bone-pop',
    'organ-windup',
    'retina-zap',
    'baler',
    'piano',
    'sausage-march',
  ])
    assert.equal(names.has(id), true, 'missing softened ' + id);
  const landing = eventAudio({ kind: 'land', x: 0, y: 0 })[0];
  const sound = ledger.artifacts.find((p) => p.id === landing);
  assert.equal(sound?.mix?.source, 'assets/audio/pit/custard-boot.mp3');
  assert.equal(
    ledger.artifacts.reduce((n, p) => n + p.bytes, 0),
    ledger.totalBytes,
  );
  assert.equal(mastered < 237939, true);
  for (const id of extra) assert.equal(names.has(id), true, id);
  for (const id of hatch) assert.ok(names.has(id), id);
  assert.ok(hatchBytes > 0 && hatchBytes < 14000);
  assert.ok(added > 0 && added < 19000);
  assert.ok(launch > 0 && launch < 5200);
  assert.ok(slurp > 0 && slurp < 4800);
  for (const id of signatures) assert.ok(names.has(id), id);
  assert.ok(signature > 0 && signature < 26000);
  for (const id of contacts) assert.equal(names.has(id), true, id);
  assert.ok(contact > 0 && contact < 10500);
});
