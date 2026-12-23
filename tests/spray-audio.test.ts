import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { recordedSet } from '../lib/game/audio/live-mix';
import { spraySound, sprayTake } from '../lib/game/audio/mix/runway';
import { prepareEffect, RELEASE } from '../lib/game/audio/envelope';
import { playEventSounds } from '../lib/game/audio/samples';
import {
  eventAudio,
  sharedRecordings,
} from '../lib/game/catalogue/audio-assets';
import { landingOnly } from '../lib/game/audio/mix/landing';
import { crossing, gout } from '../lib/game/acts/crossing';
import {
  createGame,
  stepGame,
  STEP,
  type GameEvent,
} from '../lib/game/simulation';
import { takeoff } from './support/landing';
import { studio } from './support/studio';

const beats = ['crossing', 'skid', 'bed', 'rise', 'fall'] as const;
const recordings = ['blood-bag', 'giblet-pop', 'water', 'teethchomp', 'splat'];

function sprayState(version = 11) {
  const s = createGame(5);
  s.contentVersion = version;
  s.phase = 'flight';
  for (const beat of beats) spraySound(s, beat);
  return s;
}

void test('both hoof strikes, the spring and two airborne sprays use five already warm recordings', () => {
  const { opening, shared } = sharedRecordings();
  const ready = new Set<string>([
    ...opening,
    ...shared.filter((id) => !landingOnly(id)),
  ]);
  const state = takeoff('farm', 15, 'standard', 'centre', ['spring'], 11);
  const jets: number[] = [];
  while (state.phase === 'flight' && state.phaseTime < gout.fall + 0.1) {
    const count = state.events.length;
    stepGame(state);
    if (state.events.slice(count).some(sprayTake)) jets.push(state.phaseTime);
  }
  const cues = state.events.filter(sprayTake);
  assert.deepEqual(
    cues.map((e) => e.sound),
    recordings,
  );
  assert.equal(new Set(cues.map((e) => e.id)).size, beats.length);
  assert.equal(cues[0]?.x, crossing(state.seed, 0));
  assert.equal(cues[1]?.x, crossing(state.seed, 1));
  for (const [i, time] of [gout.rise, gout.fall].entries()) {
    const at = jets[i] ?? assert.fail('Missing burst');
    assert.ok(at >= time && at < time + STEP + 1e-8);
  }
  for (const e of cues) {
    const [file] = eventAudio(e);
    assert.ok(file && ready.has(file));
    assert.deepEqual(eventAudio(e, true), []);
  }
  assert.equal(sprayState(10).events.length, 0);
  assert.deepEqual(
    recordedSet(cues, state).files.slice(-beats.length),
    recordings,
  );
  assert.deepEqual(
    recordedSet(cues, state, true).files,
    recordedSet([], state, true).files,
  );
});

async function stage(t: TestContext) {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  const s = sprayState();
  const device = audio.context ?? assert.fail('Missing output');
  const voices = [...recordings, 'ring', 'flap'];
  const buffers = new Map(
    voices.map((key) => [key, device.createBuffer(1, 22050, 22050)] as const),
  );
  Object.assign(audio, { buffers });
  audio.music = false;
  audio.tick(s);
  return { audio, context, tracks, buffers, cues: s.events };
}

void test('these cuts use one short voice each and leave other takes of the same recordings alone', async (t) => {
  const { audio, context, buffers, tracks, cues } = await stage(t);
  for (const e of cues) {
    const id = e.sound ?? assert.fail();
    const take = sprayTake(e) ?? assert.fail();
    const count = context.starts.length;
    audio.event(e);
    audio.event(e);
    assert.equal(context.starts.length, count + 1);
    const hit = context.starts.at(-1) ?? assert.fail();
    assert.equal(hit.buffer, buffers.get(id));
    assert.equal(hit.playbackRate.value, take.pitch);
    assert.equal(hit.stopAt, hit.at + take.seconds);
    assert.ok(take.seconds < 0.38);
    context.advance(0.4);
    assert.equal(context.live().length, 0);
    const plain = { ...e, id: undefined };
    assert.equal(sprayTake(plain), undefined);
    audio.event(plain);
    const full = context.starts.at(-1) ?? assert.fail();
    assert.equal(full.playbackRate.value, 1);
    assert.equal(full.stopAt, full.at + 1);
    context.advance(1.1);
  }
  assert.deepEqual(tracks, []);
});

void test('Gentle, muted or cold spray cues make no placeholder and a seek starts afresh', async (t) => {
  const { audio, context, tracks, cues } = await stage(t);
  for (const e of cues)
    playEventSounds(e, () => assert.fail('Pending spray beeped'), new Map());
  audio.gentle = true;
  for (const e of cues) audio.event(e);
  audio.reset();
  audio.gentle = false;
  audio.effects = false;
  for (const e of cues) audio.event(e);
  assert.equal(context.starts.length, 0);
  audio.effects = true;
  audio.reset();
  for (const e of cues) audio.event(e);
  assert.equal(context.starts.length, 5);
  assert.deepEqual(tracks, []);
});

function cue(sound: string): GameEvent {
  return { kind: 'crew', sound, x: 0, y: 0 };
}

type Session = Awaited<ReturnType<typeof stage>>;
function yieldsToPickup(
  { audio, context, buffers }: Session,
  jaw: Session['context']['starts'][number],
) {
  audio.event(cue('ring'));
  const ring = context.starts.at(-1) ?? assert.fail();
  assert.equal(ring.buffer, buffers.get('ring'));
  assert.equal(jaw.stopAt, ring.at + RELEASE);
  context.advance(0.03);
  assert.equal(context.live().length, 10);
}

void test('the airborne bite can borrow silence but never cuts a fresh flap and always yields to the next command', async (t) => {
  const room = await stage(t);
  const { audio, context, buffers, cues } = room;
  const bite = cues.find((e) => e.sound === 'teethchomp') ?? assert.fail();
  const flap = buffers.get('flap') ?? assert.fail();
  flap.getChannelData(0).fill(0.32, 0, 4410);
  prepareEffect(flap, undefined);
  function crowd() {
    for (let i = 0; i < 10; i++) audio.event(cue('flap'));
    assert.equal(context.live().length, 10);
  }
  crowd();
  context.advance(0.05);
  audio.event(bite);
  assert.equal(context.starts.length, 10);
  audio.reset();
  context.advance(0.04);
  audio.event(cue('flap'));
  context.advance(0.3);
  for (let i = 0; i < 9; i++) audio.event(cue('flap'));
  audio.event(bite);
  const jaw = context.starts.at(-1) ?? assert.fail();
  assert.equal(jaw.buffer, buffers.get('teethchomp'));
  context.advance(0.015);
  audio.event(cue('ring'));
  assert.equal(context.starts.at(-1), jaw);
  context.advance(0.105);
  yieldsToPickup(room, jaw);
});

void test('a passing bite in a free slot cannot crowd out even the quietest pickup', async (t) => {
  const room = await stage(t);
  const { audio, context, cues } = room;
  const bite = cues.find((e) => e.sound === 'teethchomp') ?? assert.fail();
  for (let i = 0; i < 9; i++) audio.event(cue('flap'));
  audio.event(bite);
  const jaw = context.starts.at(-1) ?? assert.fail();
  context.advance(0.015);
  yieldsToPickup(room, jaw);
});
