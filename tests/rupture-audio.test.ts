import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { casting } from '../lib/game/acts/casting';
import { createGame, type GameEvent } from '../lib/game/game-state';
import { eventAudio, soundPriority } from '../lib/game/catalogue/audio-assets';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { CarnageLog } from '../lib/game/crash/log';
import { ruptureKind } from '../lib/game/crash/injury/butchery';
import { ruptureSounds } from '../lib/game/crash/injury/catalogue';
import { ruptureSound } from '../lib/game/crash/injury/rupture-sound';
import { recordedSet } from '../lib/game/audio/live-mix';
import { booked, quick } from './support/audio/production';
import { studio } from './support/studio';
import { drop } from './support/landing';
import recordings from '../assets/audio/ruptures/recordings.json';

const cut = (sound: string) => sound.startsWith('rupture-');
const file = (id: string) => '/audio/' + id + '.mp3';

type Print = {
  id: string;
  duration: number;
  meanDBFS: number;
  bytes: number;
  mix: { hit: number; kick: number; source: string; layers: string[] };
};

void test('each of the six ElevenLabs stings fits one 3 KiB request with room for the next hit', () => {
  const { artifacts }: { artifacts: Print[] } = JSON.parse(
    readFileSync('public/audio/manifest.json', 'utf8'),
  );
  assert.equal(ruptureSounds.length, 6);
  assert.deepEqual(
    recordings.map((r) => r.id),
    [...ruptureSounds],
  );
  assert.equal(new Set(recordings.map((r) => r.sha256)).size, 6);
  let bytes = 0;
  for (const r of recordings) {
    const mastered = artifacts.find((p) => p.id === r.id) ?? assert.fail(r.id);
    const hash = createHash('sha256').update(readFileSync(r.originalPath));
    assert.equal(hash.digest('hex'), r.sha256);
    assert.equal(r.generator, 'ElevenLabs Sound Effects');
    assert.equal(mastered.mix.source, r.originalPath);
    assert.ok(new Set(mastered.mix.layers).size >= 2);
    for (const path of mastered.mix.layers)
      assert.ok(readFileSync(path).length > 4096, path);
    assert.equal(mastered.mix.hit, 0);
    assert.ok(mastered.mix.kick >= 110 && mastered.mix.kick <= 190);
    assert.ok(mastered.meanDBFS >= -21 && mastered.meanDBFS <= -16);
    assert.ok(mastered.duration > 0.34 && mastered.duration <= 0.42);
    assert.ok(mastered.bytes < 3 * 1024, r.id);
    bytes += mastered.bytes;
  }
  assert.ok(bytes < 18 * 1024);
});

void test('only the organ reveal adds a sound. The cue never spends a physics id or gets into Gentle playback', async () => {
  await initPhysics();
  const { state, wreck } = drop({ version: 11 });
  try {
    const sheet = new CarnageLog(state, wreck);
    const before = structuredClone(state);
    for (const [kind, id] of ruptureSounds.entries()) {
      for (const level of [1, 2, 3])
        ruptureSound(state, sheet, kind + level / 10, kind, level);
      const events = sheet.drain();
      assert.equal(events.length, 1);
      const e = events[0] ?? assert.fail(id);
      assert.equal(e.time, kind + 0.2);
      assert.equal(e.foley, true);
      assert.equal(e.freeze, undefined);
      assert.equal(e.sound, id);
      assert.deepEqual(eventAudio(e), [id]);
      assert.deepEqual(eventAudio(e, true), []);
      const replay = recordedSet(events, state);
      assert.deepEqual(replay.files.filter(cut), [id]);
      assert.deepEqual(replay.optional, [id]);
      assert.deepEqual(recordedSet(events, state, true).files.filter(cut), []);
      assert.ok(soundPriority(id) > soundPriority('metalcrash'));
      assert.ok(soundPriority(id) < soundPriority('wipeout-squeeze'));
    }
    for (const options of [
      { contentVersion: 10 },
      { failed: true },
      { jumpMiss: 'late' as const },
    ])
      ruptureSound({ ...state, ...options }, sheet, 0, 0, 2);
    ruptureSound(state, sheet, 0, 70, 2);
    assert.deepEqual(sheet.drain(), []);
    assert.deepEqual(state, before);
    sheet.emit('woodbreak', 1, 2);
    assert.equal(sheet.drain()[0]?.id, state.round + '-wreck-0');
  } finally {
    wreck.dispose();
  }
});

void test('the first uncovered heart speaks on the matching solver tick in v11 only', async () => {
  await initPhysics();
  for (const version of [10, 11]) {
    const { wreck } = drop({ version, catches: 0 });
    const heard = [];
    try {
      for (let n = 0; n < 360; n++) {
        wreck.step(STEP);
        for (const e of wreck.drain()) {
          if (!e.sound || !cut(e.sound)) continue;
          heard.push(e.sound);
          const tear = wreck.snapshot().tumble?.tear;
          assert.equal(tear?.level, 2);
          assert.equal(e.time, tear?.emerged);
        }
      }
      assert.deepEqual(heard, version === 11 ? ['rupture-ribs'] : []);
    } finally {
      wreck.dispose();
    }
  }
});

void test('the six optional takes stay cold through launch preparation and only the airborne choice decodes', async (t) => {
  const { audio, requests, buffers } = booked(t);
  audio.music = false;
  const seen = new Set<string>();
  const takes = () => requests.filter((path) => path.includes('/rupture-'));
  for (let i = 0; i < 16; i++) {
    const bill = casting(25, i, 11);
    const id =
      ruptureSounds[ruptureKind(bill.wipeout)] ??
      assert.fail('Missing organ cue');
    const prior = buffers.has(id);
    const count = takes().length;
    await audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      bill,
      quick,
      11,
    );
    const state = createGame();
    state.contentVersion = 11;
    state.bill = bill;
    state.phase = 'runup';
    audio.tick(state);
    state.phase = 'flight';
    state.launched = state.paused = true;
    audio.tick(state);
    assert.equal(takes().length, count);
    state.paused = false;
    for (let n = 0; n < 32; n++) audio.tick(state);
    for (let j = 0; j < 50 && !buffers.has(id); j++) await turn();
    assert.deepEqual(takes().slice(count), prior ? [] : [file(id)]);
    assert.deepEqual([...buffers.keys()].filter(cut), [id]);
    seen.add(id);
  }
  assert.deepEqual(seen, new Set(ruptureSounds));
});

void test('Gentle, missed jumps, old challenges and muted launches never request an organ sample', async (t) => {
  const { audio, requests } = booked(t);
  audio.music = false;
  for (const mode of ['gentle', 'miss', 'legacy', 'muted']) {
    audio.gentle = mode === 'gentle';
    audio.effects = mode !== 'muted';
    const version = mode === 'legacy' ? 10 : 11;
    const bill = casting(25, 1, version);
    await audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      bill,
      quick,
      version,
    );
    const s = createGame();
    s.contentVersion = version;
    s.phase = mode === 'miss' ? 'landing' : 'flight';
    s.failed = mode === 'miss';
    s.launched = !s.failed;
    s.bill = bill;
    audio.tick(s);
    await turn();
    assert.ok(!requests.some((path) => path.includes('/rupture-')), mode);
  }
});

void test('changing Gentle during a course uses the current preference at launch', async (t) => {
  const { audio, requests, buffers } = booked(t);
  audio.music = false;
  const state = createGame();
  state.contentVersion = 11;
  state.bill = { ...casting(25, 0, 11), wipeout: 'chomper' };
  state.phase = 'flight';
  state.launched = true;
  for (const enabled of [true, false]) {
    audio.gentle = !enabled;
    await audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      state.bill,
      quick,
      11,
    );
    audio.gentle = enabled;
    audio.tick(state);
    await turn();
    assert.equal(requests.includes(file('rupture-lunch')), !enabled);
  }
  for (let n = 0; n < 50 && !buffers.has('rupture-lunch'); n++) await turn();
  assert.deepEqual([...buffers.keys()].filter(cut), ['rupture-lunch']);
});

void test('unmuting in flight starts the choice once, even if a retry takes over its pending request', async (t) => {
  const { audio, requests, blocked, buffers } = booked(t);
  audio.music = audio.effects = false;
  const state = createGame();
  state.phase = 'flight';
  state.launched = true;
  state.contentVersion = 11;
  const one = { ...casting(25, 1, 11), wipeout: 'links' as const };
  const two = { ...one, wipeout: 'bloom' as const };
  const start = async (bill: typeof state.bill) => {
    state.bill = bill;
    await audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      bill,
      quick,
      11,
    );
    audio.tick(state);
  };
  const sample = file('rupture-links');
  const waiting = Promise.withResolvers<Response>();
  let cancelled = false;
  blocked.set(sample, (signal) => {
    signal?.addEventListener('abort', () => {
      cancelled = true;
    });
    return waiting.promise;
  });
  await start(one);
  assert.ok(!requests.includes(sample));
  audio.effects = true;
  audio.tick(state);
  for (let i = 0; i < 50 && !requests.includes(sample); i++) await turn();
  assert.ok(requests.includes(sample));
  await start(one);
  assert.equal(cancelled, false);
  assert.equal(requests.filter((url) => url === sample).length, 1);
  await start(two);
  assert.equal(cancelled, true);
  waiting.resolve(
    new Response(Uint8Array.from(readFileSync('public' + sample))),
  );
  for (let i = 0; i < 50 && !buffers.has('rupture-spray'); i++) await turn();
  await turn();
  assert.deepEqual([...buffers.keys()].filter(cut), ['rupture-spray']);
});

void test('a missing organ print leaves the rest of a replay playable', async (t) => {
  const { audio, blocked, buffers, requests } = booked(t);
  const s = createGame();
  s.contentVersion = 11;
  s.phase = 'landing';
  const optional = 'rupture-ribs';
  blocked.set(file(optional), async () => new Response(null, { status: 404 }));
  await audio.prepare(
    [
      { kind: 'crew', sound: optional, foley: true, x: 0, y: 0 },
      { kind: 'crunch', sound: 'metalcrash', x: 0, y: 0 },
    ],
    s,
  );
  assert.ok(requests.includes(file(optional)));
  assert.equal(buffers.has(optional), false);
  assert.equal(buffers.has('metalcrash'), true);
});

void test('an unavailable or muted wet sting adds no placeholder, and duplicate frames cannot retrigger a heard one', async (t) => {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  const sound = ruptureSounds[0];
  const e: GameEvent = {
    kind: 'crew',
    sound,
    id: 'one',
    x: 0,
    y: 0,
    foley: true,
  };
  const tone = t.mock.method(audio, 'note');
  const buffers = new Map();
  Object.assign(audio, { buffers });
  audio.event(e);
  assert.equal(tone.mock.callCount(), 0);
  assert.deepEqual(tracks, []);
  buffers.set(sound, { duration: 0.418 });
  audio.event(e);
  audio.gentle = true;
  audio.event({ ...e, id: 'two' });
  assert.equal(context.live().length, 0);
  audio.gentle = false;
  audio.reset();
  audio.event(e);
  audio.event(e);
  assert.equal(context.live().length, 1);
  assert.equal(context.live()[0]?.buffer, buffers.get(sound));
});

void test('the late answer rises behind a busy hit without turning down the punch or the head reveal', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  const bed = ['splat', 'woodbreak', 'donkey-punch', 'wipeout-dice'];
  const sound = 'rupture-ribs';
  const buffers = new Map(
    [...bed, sound].map((id) => [id, { duration: 0.418 }]),
  );
  Object.assign(audio, { buffers });
  for (const id of bed) audio.event({ kind: 'crew', sound: id, x: 0, y: 0 });
  const levels = () =>
    context
      .live()
      .slice(0, bed.length)
      .map((source) => source.output?.gain.value);
  const before = levels();
  assert.equal(before.length, bed.length);
  const channel = context.createGain();
  const lift = t.mock.method(channel.gain, 'setTargetAtTime');
  t.mock.method(context, 'createGain', () => channel);
  audio.event({ kind: 'crew', sound, foley: true, value: 0.91, x: 0, y: 0 });
  assert.deepEqual(levels(), before);
  const voice = context.live().at(-1) ?? assert.fail('Missing answer');
  assert.equal(voice.buffer, buffers.get(sound));
  assert.equal(lift.mock.callCount(), 1);
  const [target = 0, at = 0] = Array.from(lift.mock.calls[0]?.arguments ?? []);
  assert.ok(at - voice.at >= 0.08 && at - voice.at < 0.12);
  assert.ok(target > 0.45 && target < 0.6);
});
