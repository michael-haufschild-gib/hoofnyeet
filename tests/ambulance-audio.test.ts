import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import takes from '../assets/audio/ambulance/recordings.json';
import { cueBounds } from '../lib/game/audio/envelope';
import { recordedSet } from '../lib/game/audio/live-mix';
import { ROAD_CUTS, roadBeat, type RoadBeat } from '../lib/game/audio/mix/road';
import { roadSound } from '../lib/game/audio/mix/road-sound';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import { initPhysics } from '../lib/game/crash';
import { CarnageLog } from '../lib/game/crash/log';
import { createGame, type GameEvent } from '../lib/game/game-state';
import { STEP } from '../lib/game/simulation';
import { booked, quick } from './support/audio/production';
import { drop } from './support/landing';
import { studio } from './support/studio';

const file = '/audio/ambulance.mp3';
const crunch = (sound: string, value = 1): GameEvent => ({
  kind: 'crunch',
  x: 0,
  y: 0,
  sound,
  value,
});
const van = (beat: RoadBeat): GameEvent => ({
  ...crunch('road-' + beat),
  id: '1-road-' + beat,
  foley: true,
});
const pass = ['chase', 'front', 'rear', 'clear'] as const;

void test('each wheel has its own boundary in the verified mobile master', () => {
  for (const take of takes) {
    assert.equal(take.generator, 'ElevenLabs Sound Effects');
    assert.equal(
      createHash('sha256')
        .update(readFileSync(take.originalPath))
        .digest('hex'),
      take.sha256,
    );
  }
  const data = Uint8Array.from(readFileSync('public' + file));
  assert.ok(data.byteLength <= 14 * 1024);
  const bounds =
    cueBounds(data.buffer) ?? assert.fail('Missing gapless header');
  const { chase, front, rear } = ROAD_CUTS;
  assert.ok(chase.seconds >= 1.6);
  assert.ok(front.skip >= chase.seconds + 0.03);
  assert.ok(rear.skip >= front.skip + front.seconds + 0.03);
  assert.ok(
    Math.abs(bounds.end - bounds.start - rear.skip - rear.seconds) < 0.001,
  );
});

void test('only the actual contact ticks publish attacks, in world pixels with no hit stop', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 11 });
  t.after(() => wreck.dispose());
  const log = new CarnageLog(state, wreck);
  for (const beat of pass) {
    wreck.step(STEP);
    roadSound(log, beat, 42, -7);
    const e = log.events.at(-1) ?? assert.fail();
    assert.equal(roadBeat(e), beat);
    assert.equal(e.time, wreck.elapsed);
    assert.equal(e.x, 42 + wreck.origin);
    assert.equal(e.y, -7);
    assert.equal(e.freeze, 0);
    assert.deepEqual(eventAudio(e), beat === 'clear' ? [] : ['ambulance']);
  }
  const events = log.drain();
  assert.equal(new Set(events.map((e) => e.id)).size, 4);
  const replay = recordedSet(events, state);
  assert.deepEqual(new Set(replay.optional), new Set(['ambulance']));
  assert.ok(!replay.files.includes('stamp'));
  assert.ok(recordedSet(events, state, true).files.includes('stamp'));
  assert.deepEqual(eventAudio(crunch('ambulance')), []);
  assert.deepEqual(eventAudio(crunch('road-rear')), []);
});

async function lane(t: TestContext, version = 11) {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  const keys = [
    'ambulance',
    'honk',
    'stamp',
    'glassbreak',
    'stomp',
    'sole-heel',
    'coin',
    'foley-aria',
    'special-59',
    'donkey-punch',
    'boneclatter',
    'blood-bag',
    'teethchomp',
    'tissue-stretch',
    'squish',
  ];
  const buffers = new Map(
    keys.map(
      (id) =>
        [
          id,
          context.createBuffer(
            id === 'sole-heel' ? 2 : 1,
            id === 'ambulance' ? 46195 : 22050,
            22050,
          ),
        ] as const,
    ),
  );
  Object.assign(audio, { buffers });
  const s = createGame();
  s.contentVersion = version;
  s.phase = 'landing';
  audio.music = false;
  audio.tick(s);
  function hit(e: GameEvent) {
    const n = context.starts.length;
    audio.event(e);
    return context.starts[n] ?? assert.fail('Lost ' + e.sound);
  }
  return { audio, context, tracks, buffers, hit };
}

void test('a miss leaves silently and seek or mute releases the horn', async (t) => {
  const { audio, context, hit } = await lane(t);
  const glass = hit(crunch('glassbreak'));
  context.advance(0.1);
  const chase = hit(van('chase'));
  assert.ok(glass.stopAt < chase.at + 0.009);
  assert.ok(chase.stopAt - chase.at <= ROAD_CUTS.chase.seconds + 0.0001);
  audio.event(van('chase'));
  const horn = hit({ ...crunch('honk'), move: true });
  audio.event(crunch('glassbreak'));
  audio.event(crunch('honk'));
  context.advance(0.69);
  audio.event(van('clear'));
  context.advance(0.02);
  assert.deepEqual(context.live(), [horn]);
  assert.equal(context.starts.length, 3);
  hit(crunch('glassbreak'));
  audio.reset();
  context.advance(0.02);
  hit(van('chase'));
  context.advance(0.1);
  audio.effects = false;
  context.advance(0.02);
  for (const beat of pass) audio.event(van(beat));
  assert.deepEqual(context.live(), []);
  audio.effects = true;
  audio.reset();
  const fresh = hit(van('chase'));
  context.advance(1.8);
  assert.equal(context.starts.at(-1), fresh);
  assert.deepEqual(context.live(), []);
});

void test('an early or late contact hands off at capacity without losing inputs, singer or boot', async (t) => {
  const { audio, context, hit } = await lane(t);
  for (const gap of [0.107, 0.17, 0.25]) {
    audio.reset();
    context.advance(0.02);
    const siren = hit(van('chase'));
    context.advance(0.68);
    const singer = hit(crunch('foley-aria'));
    const move = hit({ ...crunch('donkey-punch'), move: true });
    const stunt = hit(crunch('special-59'));
    for (let n = 0; n < 6; n++) hit(crunch('coin'));
    assert.equal(context.live().length, 10);
    const front = hit(van('front'));
    assert.equal(front.offset, ROAD_CUTS.front.skip);
    assert.ok(siren.stopAt < front.at + 0.009);
    context.advance(gap);
    const rear = hit(van('rear'));
    assert.equal(rear.offset, ROAD_CUTS.rear.skip);
    assert.ok(Math.abs(rear.at - front.at - gap) < 0.0001);
    assert.ok(front.stopAt <= rear.at + 0.009);
    audio.event(van('rear'));
    context.advance(0.052);
    for (const node of [singer, move, stunt, rear])
      assert.ok(context.live().includes(node));
    assert.deepEqual(singer.output?.gain.targets, []);
    const wind = hit(crunch('stomp'));
    assert.ok(rear.stopAt <= wind.at + 0.009);
    assert.deepEqual(singer.output?.gain.targets, []);
    context.advance(0.2);
    const sole = hit({ ...crunch('wallop'), footstep: 'sole-heel' });
    assert.ok(wind.stopAt <= sole.at + 0.009);
    assert.equal(singer.output?.gain.targets.length, 1);
  }
});

void test('Gentle keeps the siren and dry tyres, cold playback borrows the horn without extra requests', async (t) => {
  const { audio, context, hit, buffers, tracks } = await lane(t);
  for (const gentle of [true, false]) {
    audio.reset();
    audio.gentle = gentle;
    if (!gentle) buffers.delete('ambulance');
    const driver = hit(van('chase'));
    assert.equal(driver.buffer, buffers.get(gentle ? 'ambulance' : 'honk'));
    context.advance(0.8);
    const front = hit(van('front'));
    context.advance(0.14);
    const rear = hit(van('rear'));
    assert.equal(front.buffer, buffers.get('stamp'));
    assert.equal(rear.buffer, front.buffer);
    assert.notEqual(front.playbackRate.value, rear.playbackRate.value);
  }
  audio.reset();
  buffers.clear();
  const count = context.starts.length;
  for (const beat of pass) audio.event(van(beat));
  assert.equal(context.starts.length, count);
  assert.deepEqual(tracks, []);
});

void test('the optional single print starts only on a v11 flight and survives a quick retry', async (t) => {
  const { audio, requests, buffers } = booked(t);
  audio.music = false;
  const launch = async (version: number) => {
    await audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      undefined,
      quick,
      version,
    );
    const s = createGame();
    s.contentVersion = version;
    s.phase = 'runup';
    audio.tick(s);
    return s;
  };
  const old = await launch(10);
  old.phase = 'flight';
  old.launched = true;
  audio.tick(old);
  const miss = await launch(11);
  miss.phase = 'landing';
  miss.failed = true;
  audio.tick(miss);
  const s = await launch(11);
  s.phase = 'flight';
  s.launched = true;
  s.paused = true;
  audio.tick(s);
  assert.ok(!requests.includes(file));
  s.paused = false;
  for (let i = 0; i < 20; i++) audio.tick(s);
  for (let i = 0; i < 50 && !buffers.has('ambulance'); i++) await turn();
  assert.ok(buffers.has('ambulance'));
  await launch(11);
  audio.tick(s);
  assert.deepEqual(
    requests.filter((p) => p === file),
    [file],
  );
});

void test('same-frame background material piles coalesce in v11, keeping gestures and subsequent hits', async (t) => {
  for (const version of [10, 11]) {
    const { audio, context, hit } = await lane(t, version);
    const bone = crunch('boneclatter', 0.5);
    for (let i = 0; i < 3; i++) audio.event(bone);
    assert.equal(context.starts.length, version === 11 ? 1 : 3);
    hit({ ...bone, move: true });
    hit({ ...bone, foley: true, storm: true });
    context.advance(1 / 60);
    hit(bone);
  }
});

void test('storm collisions retain their own recordings outside of the supper and automatic skip cues', async (t) => {
  const { audio, hit } = await lane(t);
  for (const sound of ['teethchomp', 'tissue-stretch', 'squish']) {
    const e: GameEvent = { ...crunch(sound, 0.82), foley: true, storm: true };
    assert.deepEqual(eventAudio(e, true), [sound]);
    audio.gentle = true;
    const source = hit(e);
    assert.equal(source.offset, 0);
    assert.equal(source.playbackRate.value, 1);
  }
});
