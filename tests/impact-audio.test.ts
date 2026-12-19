import assert from 'node:assert/strict';
import test from 'node:test';
import {
  eventAudio,
  levelAudio,
  soundPriority,
  type AudioId,
} from '../lib/game/catalogue/audio-assets';
import { recordedSet } from '../lib/game/audio/live-mix';
import { playEventSounds } from '../lib/game/audio/samples';
import { createGame, type GameEvent } from '../lib/game/simulation';
import { studio } from './support/studio';

void test('a recorded fart keeps its own attack and the same two voices even after changing equipment', () => {
  for (const [power, accent] of [
    [1, 'flap'],
    [1.6, 'gore-ignite'],
  ] as const) {
    const event: GameEvent = {
      kind: 'flap',
      x: 0,
      y: 0,
      propulsion: { x: 0, y: 0, vx: 70, vy: -35, power, angle: 0 },
    };
    const state = createGame();
    state.phase = 'flight';
    state.equipment = power === 1 ? ['beans', 'tailwind'] : [];
    const files = recordedSet([event], state).files;
    const heard: string[] = [];
    playEventSounds(event, (id) => heard.push(id));
    assert.deepEqual(heard, ['squish', accent]);
    assert.deepEqual(files.slice(-2), heard);
    assert.equal(soundPriority(accent), soundPriority('flap'));
  }
});

const hits = [
  ['hide-scrape', 'stamp'],
  ['meat-slap', 'splat'],
  ['gut-bomb', 'water'],
] as const;
function hit(sound: string, value: number, seed = 11): GameEvent {
  return {
    kind: 'crunch',
    sound,
    x: 1,
    y: 2,
    value,
    carnage: {
      kind: 'impact',
      id: 'k',
      at: 1,
      x: 1,
      y: 2,
      seed,
      power: value,
      world: 'farm',
    },
  };
}

function play(e: GameEvent) {
  const voices: { id: string; gain: number; rate: number }[] = [];
  playEventSounds(e, (id, gain, rate = 1) => voices.push({ id, gain, rate }));
  assert.equal(voices.length, 1);
  return voices[0] ?? assert.fail('Missing sample');
}

void test('a scrape, slap and rupture have their own masters on a bare pony and on playback', () => {
  const course = levelAudio('farm', false, { mode: 'quick', equipment: [] });
  const events = hits.map(([sound]) => hit(sound, 0.8));
  const replay = recordedSet(events, createGame());
  const tame = recordedSet(events, createGame(), true);
  for (const [sound, substitute] of hits) {
    const event = hit(sound, 0.8);
    assert.deepEqual(eventAudio(event), [sound]);
    assert.ok(course.includes(sound));
    assert.ok(replay.files.includes(sound));
    assert.equal(play(event).id, sound);
    assert.deepEqual(eventAudio(event, true), [substitute]);
    assert.ok(!tame.files.includes(sound));
    assert.ok(tame.files.includes(substitute));
  }
});

function dive(speed: number) {
  const e = hit('hide-scrape', 0.76);
  if (!e.carnage) assert.fail('No ground receipt');
  e.carnage.contact = { grade: 1, nx: 0, ny: 1, speed, slide: 19, rig: true };
  return e;
}

void test('a real first dive sounds as heavy as its splash, with the same single sample on replay', () => {
  const events = [3.96, 4.8, 6.56].map(dive);
  const loud = hits.map(([id]) => id);
  const quiet = hits.map(([, substitute]) => substitute);
  assert.deepEqual(
    events.map((e) => play(e).id),
    loud,
  );
  assert.deepEqual(recordedSet(events, createGame()).files.slice(-3), loud);
  assert.deepEqual(
    recordedSet(events, createGame(), true).files.slice(-3),
    quiet,
  );
  for (const e of events) {
    const c = e.carnage?.contact;
    if (!c) assert.fail('Lost contact');
    assert.equal(c.grade, 1);
    delete c.rig;
    assert.equal(play(e).id, 'hide-scrape');
  }
});

void test('a harder contact falls in pitch and grows louder within each weight, locked to its seed', () => {
  for (const [id] of hits) {
    const light = play(hit(id, 0.34));
    const heavy = play(hit(id, 1));
    const second = play(hit(id, 1, 94389));
    assert.ok(light.gain < heavy.gain && heavy.gain <= 1);
    assert.ok(light.rate - heavy.rate > 0.09);
    assert.ok(light.rate <= 1.25 && heavy.rate >= 0.8);
    assert.notEqual(heavy.rate, second.rate);
    assert.deepEqual(heavy, play(hit(id, 1)));
  }
  assert.deepEqual(play(hit('bone-pop', 0.81)), {
    id: 'bone-pop',
    gain: 0.81,
    rate: 1,
  });
  assert.deepEqual(play(hit('blood-bag', 0.77)), {
    id: 'blood-bag',
    gain: 0.77,
    rate: 1,
  });
});

void test('two impacts that reach the log volume cap retain their difference in weight', () => {
  const mix = (power: number) =>
    play({ ...hit('gut-bomb', power), value: 0.9 });
  const heavy = mix(1.7);
  const brutal = mix(2.55);
  assert.ok(heavy.gain < brutal.gain && brutal.gain <= 0.9);
  assert.ok(heavy.rate > brutal.rate && brutal.rate >= 0.8);
  assert.deepEqual(mix(Number.NaN), mix(0.9));
});

void test('a burst can replace debris and the lesser hits, never a player action or finale', () => {
  const burst = soundPriority('gut-bomb');
  assert.ok(soundPriority('hide-scrape') > soundPriority('woodbreak'));
  assert.ok(soundPriority('meat-slap') > soundPriority('hide-scrape'));
  assert.ok(soundPriority('meat-slap') > soundPriority('piano'));
  assert.ok(burst > soundPriority('meat-slap'));
  assert.ok(burst <= soundPriority('donkey-punch'));
  assert.ok(burst < soundPriority('nuclear'));
});

async function landingMix() {
  const { audio, context } = await studio();
  const buffers = new Map(
    levelAudio('farm', false).map((id) => [id, { duration: 1 }]),
  );
  Object.assign(audio, { buffers });
  const heard = (id: AudioId) =>
    context.live().filter((s) => s.buffer === buffers.get(id));
  return { audio, context, heard };
}

void test('one jam splash and one splinter leave the landing and Dentures intact even before the first contact', async () => {
  const { audio, context, heard } = await landingMix();
  audio.event({ kind: 'land', x: 0, y: 0 });
  audio.event(hit('boneclatter', 0.8));
  audio.event(hit('teethchomp', 0.8));
  for (let i = 0; i < 5; i++) {
    if (i < 2) audio.event(hit('woodbreak', 0.5));
    audio.event(hit('splat', 0.5));
  }
  audio.event(dive(6.56));
  assert.equal(context.starts.length, 6);
  for (const id of [
    'squish',
    'boneclatter',
    'teethchomp',
    'woodbreak',
    'splat',
    'gut-bomb',
  ] as const)
    assert.equal(heard(id).length, 1, id);
  const volume = (id: AudioId) => heard(id)[0]?.output?.gain.value ?? 0;
  assert.ok(volume('gut-bomb') > volume('splat') + volume('woodbreak'));
  for (const id of [
    'woodbreak',
    'splat',
    'metalcrash',
    'sheep',
    'explosion',
  ] as const) {
    context.advance(0.067);
    const before: number = context.starts.length;
    for (let i = 0; i < 5; i++) audio.event(hit(id, 0.5));
    assert.equal(context.starts.length - before, 1, id);
    assert.equal(heard(id).at(-1), context.starts.at(-1), id);
  }
  const count = context.starts.length;
  audio.reset();
  audio.event(hit('explosion', 0.8));
  assert.equal(context.starts.length, count + 1);
  audio.dispose();
});

void test('a gentle slap still leads when its substitute is also the debris sample', async () => {
  const { audio, heard } = await landingMix();
  audio.gentle = true;
  for (let i = 0; i < 5; i++) audio.event(hit('splat', 0.5));
  audio.event(dive(4.8));
  const splats = heard('splat');
  assert.equal(splats.length, 2);
  assert.notEqual(splats[0]?.playbackRate.value, splats[1]?.playbackRate.value);
  assert.equal(heard('meat-slap').length, 0);
  audio.dispose();
});

void test('a rupture behind a heavy first dive keeps both attacks and smoothly lowers only the older tail', async () => {
  for (const [gap, gentle] of [
    [0.04, false],
    [0.087, true],
    [2 / 15, false],
  ] as const) {
    const { audio, context, heard } = await landingMix();
    audio.gentle = gentle;
    const id = gentle ? 'water' : 'gut-bomb';
    audio.event(dive(6.64));
    const first = heard(id)[0] ?? assert.fail('Missing first dive');
    const level = first.output?.gain.value ?? 0;
    const end = first.stopAt;
    context.advance(gap);
    const rupture = hit('gut-bomb', 1.8, 82);
    audio.event(rupture);
    const second = heard(id)[1] ?? assert.fail('Missing glass strike');
    assert.ok(Math.abs(second.at - first.at - gap) < 1 / context.sampleRate);
    assert.ok(second.playbackRate.value < first.playbackRate.value);
    assert.ok((second.output?.gain.value ?? 0) > level);
    const tail = first.output?.gain.ramps.at(-1);
    assert.ok(tail && tail.value > 0 && tail.value < level);
    assert.ok(tail.time > second.at && tail.time < second.at + 0.02);
    assert.equal(first.stopAt, end);
    audio.event(rupture);
    assert.equal(heard(id).length, 2, 'no doubled attack on this beat');
    context.advance(0.25);
    audio.event(rupture);
    assert.equal(heard(id).length, 3);
    assert.equal(second.output?.gain.ramps.length, 0);
    audio.dispose();
  }
});

void test('a blocked rupture leaves the first attack at full level under nine fresh punches', async () => {
  const { audio, context, heard } = await landingMix();
  audio.event(dive(6.64));
  for (let i = 0; i < 9; i++) audio.event(hit('donkey-punch', 0.87));
  context.advance(0.087);
  audio.event(hit('gut-bomb', 1.8));
  assert.equal(heard('donkey-punch').length, 9);
  const strikes = heard('gut-bomb');
  assert.equal(strikes.length, 1);
  assert.equal(strikes[0]?.output?.gain.ramps.length, 0);
  audio.dispose();
});
