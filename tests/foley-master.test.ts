import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import { arrivals } from '../lib/game/data/fourth';
import { voices } from '../lib/game/special/bank';
import {
  bootSounds,
  soles,
  WILD_FEET,
} from '../lib/game/catalogue/shoes/footwear';
import { soloAudio } from '../lib/game/acts/soloists';
import { isBystander } from '../lib/game/mayhem/lines';
import { WORLDS } from '../lib/game/content';
import { wipeoutSounds } from '../lib/game/crash/injury/catalogue';
import { RIVAL_SOUNDS } from '../lib/game/data/roadshow';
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
  const rivals = new Set<string>(Object.values(RIVAL_SOUNDS));
  const fourth = new Set<string>(arrivals.map(({ id }) => LOCAL_FOLEY[id]));
  const performers = new Set<string>(voices);
  const steps = new Set<string>(soles);
  const soloists = new Set<string>(soloAudio);
  const hits = new Set(['sole-heel', 'sole-crack']);
  let fourthSize = 0,
    acts = 0,
    replies = 0;
  const hatch = new Set(['boot-cluck', 'hen-riot']);
  let hatchBytes = 0;
  let signature = 0;
  let slurp = 0;
  let launch = 0;
  let added = 0;
  let mastered = 0;
  let mobile = 0;
  const remixes = new Set<string>();
  const stings = new Set(['win', 'lose', 'upgrade']);
  const names = new Set<string>();
  for (const p of ledger.artifacts) {
    if (!p.mix) continue;
    const bytes = read('public/audio/' + p.filename);
    assert.equal(
      p.mix.sha256,
      createHash('sha256').update(bytes).digest('hex'),
    );
    assert.equal(bytes.length, p.bytes);
    assert.equal(p.channels, stings.has(p.id) || hits.has(p.id) ? 2 : 1);
    assert.equal(p.sampleRate, 22050);
    assert.equal(p.peakDBFS <= -4 && p.peakDBFS >= -18, true, p.id);
    names.add(p.id);
    if (p.mix.source.startsWith('assets/audio/mobile/')) {
      mobile += p.bytes;
      remixes.add(p.id);
      assert.ok(read(p.mix.source).length > p.bytes, p.id);
    } else if (
      p.mix.source.startsWith('assets/audio/retorts/') ||
      p.mix.source.startsWith('assets/audio/ruptures/')
    ) {
      assert.ok(p.bytes < 3 * 1024, p.id);
    } else if (soloists.has(p.id)) {
      // One booked singer brings two short lines, never the whole ensemble.
      assert.ok(p.mix.source.startsWith('assets/audio/divas/'), p.id);
      assert.ok(p.bytes < 20 * 1024, p.id);
    } else if (isBystander(p.id)) {
      // The next building brings one line and one crash, just before it is hit.
      const line = p.id.startsWith('line-');
      const booth = line ? 'victims/' : 'havoc/';
      assert.ok(p.mix.source.startsWith('assets/audio/' + booth), p.id);
      assert.ok(p.bytes < (line ? 17 : 10) * 1024, p.id);
    } else if (p.id === 'ambulance') {
      assert.equal(p.mix.source, 'assets/audio/ambulance/road-yelp.mp3');
      assert.ok(p.bytes <= 14 * 1024);
    } else if (p.id.startsWith('wipeout-')) {
      assert.ok(p.bytes < 4 * 1024, p.id);
    } else if (performers.has(p.id) || steps.has(p.id)) {
      const act = performers.has(p.id);
      assert.ok(
        p.mix.source.startsWith(
          'assets/audio/' + (act ? 'special/' : 'footsteps/'),
        ),
        p.id,
      );
      assert.ok(p.bytes < 9 * 1024, p.id);
      if (act) acts += p.bytes;
      else if (hits.has(p.id)) assert.ok(p.bytes <= 7 * 1024, p.id);
      else replies += p.bytes;
    } else if (rivals.has(p.id) || fourth.has(p.id)) {
      if (fourth.has(p.id)) fourthSize += p.bytes;
      assert.ok(p.bytes < 10 * 1024, p.id);
      assert.equal(p.mix.source, 'assets/audio/fury/' + p.id + '.mp3');
      assert.ok(read(p.mix.source).length > p.bytes, p.id);
    } else if (p.id === 'mule-bell') launch += p.bytes;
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
  assert.equal(remixes.size, 37);
  assert.ok(mobile < 316 * 1024);
  for (const id of [
    'boing',
    'teethchomp',
    'giblet-pop',
    'giblet-burp',
    'giblet-squeak',
    ...stings,
  ])
    assert.ok(remixes.has(id), id);
  for (const id of extra) assert.equal(names.has(id), true, id);
  for (const id of rivals) assert.ok(names.has(id), id);
  for (const id of hatch) assert.ok(names.has(id), id);
  assert.ok(hatchBytes > 0 && hatchBytes < 14000);
  assert.ok(added > 0 && added < 19000);
  assert.ok(launch > 0 && launch < 5200);
  assert.ok(slurp > 0 && slurp < 4800);
  for (const id of signatures) assert.ok(names.has(id), id);
  for (const key of [...voices, ...soles]) assert.ok(names.has(key), key);
  assert.equal(performers.size, 78);
  assert.equal(steps.size, 9);
  assert.ok(replies > 0 && replies < 22 * 1024);
  // Each booking still transfers just two files. Charge the combined
  // stereo dive and thump once, even for a guest taking over at launch.
  const bytes = new Map(ledger.artifacts.map((p) => [p.id, p.bytes]));
  const bookings = [
    ...WORLDS.map(({ id }) => bootSounds(id)),
    ...WILD_FEET.map((actor) => bootSounds('farm', actor)),
  ];
  for (const [hit, reply] of bookings) {
    assert.ok(hits.has(hit));
    assert.ok(
      (bytes.get(hit) ?? Infinity) + (bytes.get(reply) ?? Infinity) < 11 * 1024,
    );
  }
  assert.ok(acts > 0 && acts < 528 * 1024);
  assert.ok(fourthSize > 0 && fourthSize < 41 * 1024);
  assert.ok(signature > 0 && signature < 26000);
  for (const id of contacts) assert.equal(names.has(id), true, id);
  assert.ok(contact > 0 && contact < 10500);
});

void test('each injury has one original performance and one layered two-beat mobile master', () => {
  const read = (path: string) =>
    readFileSync(new URL('../' + path, import.meta.url));
  const sources: {
    id: string;
    originalPath: string;
    sha256: string;
    generator: string;
  }[] = JSON.parse(read('assets/audio/wipeouts/recordings.json').toString());
  type Master = Print & {
    duration: number;
    meanDBFS: number;
    mix: { layers: string[]; hit: number; kick: number };
  };
  const { artifacts }: { artifacts: Master[] } = JSON.parse(
    read('public/audio/manifest.json').toString(),
  );
  const masters = artifacts.filter((p) => p.id.startsWith('wipeout-'));
  const expected = [...wipeoutSounds].sort();
  assert.equal(expected.length, 15);
  assert.deepEqual(sources.map((p) => p.id).sort(), expected);
  assert.deepEqual(masters.map((p) => p.id).sort(), expected);
  assert.equal(new Set(sources.map((p) => p.sha256)).size, expected.length);
  assert.equal(new Set(masters.map((p) => p.mix.sha256)).size, expected.length);
  for (const p of masters) {
    const source = sources.find((s) => s.id === p.id);
    assert.equal(source?.generator, 'ElevenLabs Sound Effects');
    assert.equal(source?.originalPath, p.mix.source);
    assert.equal(
      source?.sha256,
      createHash('sha256').update(read(p.mix.source)).digest('hex'),
    );
    assert.ok(new Set(p.mix.layers).size >= 2, p.id);
    for (const layer of p.mix.layers) assert.ok(read(layer).length > 0, layer);
    assert.equal(p.mix.hit, 0);
    assert.equal(p.mix.kick, 220);
    assert.ok(p.duration > 0.4 && p.duration <= 0.65, p.id);
    assert.ok(p.meanDBFS >= -23 && p.meanDBFS <= -16, p.id);
  }
});
