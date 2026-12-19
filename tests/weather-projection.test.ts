import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  createGame,
  jumpTarget,
  PHYSICS,
  startGame,
  stepGame,
  STEP,
  type GameEvent,
  type GameState,
} from '../lib/game/simulation';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { recordPerkEvent } from '../lib/game/effects/motion/perk-motion';
import { recordPose } from '../lib/game/session/capture';
import { buildRecording } from '../lib/game/session/session-view';
import { captureMotion } from '../lib/game/sharing/body-motion';
import { restoreIncident } from '../lib/game/sharing/archive';
import { clipWindow } from '../lib/game/sharing/story';
import { createTimeline } from '../lib/game/playback/timeline';
import { Playhead } from '../lib/game/playback/player';

function attempt(
  stride: number,
  jump = true,
  opening?: NonNullable<GameState['bill']>['opening'],
  version?: number,
) {
  const state = createGame();
  startGame(state);
  if (version !== undefined) state.contentVersion = version;
  state.reactive = true;
  if (opening) state.bill = { opening, apex: 'rally', finale: 'billiards' };
  const frames: GameState[] = [];
  const recordedEvents: GameEvent[] = [];
  const renderer = {
    hat: 'space',
    ponyId: 'buttercup',
    reduced: true,
    gentle: false,
  } as const;
  const c = {
    state,
    recordedEvents,
    frames,
    renderer,
    recordTime: 0,
    attemptAppearance: undefined,
  };
  let run = 0,
    tick = 0,
    rolled = false;
  function sample(input = false) {
    const events = state.events.splice(0);
    for (const event of events)
      recordedEvents.push({
        ...recordPerkEvent(event, state),
        time: c.recordTime,
      });
    if (input || events.length || tick % 4 === 0) recordPose(c);
  }
  function press(action: 'primary' | 'secondary') {
    act(state, action);
    sample(true);
  }
  while (tick < 2400) {
    if (state.phase === 'runup') {
      if (run++ % stride === 0) press('primary');
      if (jump && state.x >= jumpTarget(state).center) press('secondary');
    }
    if (state.phase === 'flight' && !rolled && state.phaseTime > 0.84) {
      press('secondary');
      rolled = true;
    }
    stepGame(state);
    c.recordTime += STEP;
    tick++;
    sample();
    if (state.phase === 'landing' && !state.failed) return c;
    if (state.phase === 'results') return c;
  }
  assert.fail('Attempt did not reach the ground');
}

function hearing(player: Playhead) {
  const heard: string[] = [];
  player.advance(90, (event) => {
    if (event.kind === 'weather' && event.sound) heard.push(event.sound);
    if (event.kind === 'jump' || event.kind === 'bounce')
      heard.push(event.kind);
  });
  return heard;
}

void test('a packed gallop plays ignition, jump and tenor in sync with the archived launch', async () => {
  const c = attempt(18, true, undefined, 9);
  await initPhysics();
  const crash = new CrashWorld(c.state);
  try {
    c.state.wreck = crash.snapshot();
    recordPose(c);
  } finally {
    crash.dispose();
  }
  const film = buildRecording(c);
  const packed = captureMotion(film);
  if (!packed.motion) assert.fail('The crash never reached the pose stream');
  const archived = restoreIncident(
    structuredClone({
      id: 'storm',
      name: 'Storm',
      created: 123,
      distance: c.state.distance,
      havoc: c.state.havoc,
      ...packed,
    }),
  ).recording;
  assert.deepEqual(archived, film);
  const view = createTimeline(
    archived.frames,
    archived.events,
    archived.appearance,
  );
  const player = new Playhead(view);
  assert.deepEqual(hearing(player), [
    'foley-flare',
    'jump',
    'foley-tenor',
    'bounce',
    'foley-crack',
    'foley-xray',
    'foley-thunder',
    'foley-raspberry',
    'foley-sizzle',
  ]);
  assert.equal(view.start, c.state.weather?.burning);
  assert.equal(clipWindow(archived).first, view.start);
  const launch = view.landmarks.find((mark) => mark.kind === 'launch');
  if (!launch) assert.fail('No way to skip the coast');
  player.seek(launch.time);
  assert.equal(player.sample.phase, 'flight');
  assert.equal(player.sample.phaseTime, 0);
  const jump = view.events.find((beat) => beat.kind === 'jump');
  const tenor = view.events.find((beat) => beat.sound === 'foley-tenor');
  if (!jump || !tenor) assert.fail('Missing launch cues');
  player.seek(tenor.time - view.start);
  assert.equal(player.sample.phase, 'compression');
  assert.equal(player.sample.phaseTime, 0);
  assert.equal(player.sample.weather?.strike, undefined);
  assert.equal(player.sample.wreck, null);
  player.seek(jump.time - view.start - STEP / 2);
  assert.equal(player.sample.phase, 'runup');
  player.seek(jump.time - view.start);
  assert.equal(player.sample.phase, 'approach');
  assert.equal(player.sample.vy, PHYSICS.jump);
});

void test('guided takeoff keeps the actual ballistic launch vector through the first playback tick', () => {
  const source = attempt(18);
  const at = source.frames.find((s) => s.phase === 'approach');
  if (!at) assert.fail('No launch');
  assert.notEqual(at.vy, PHYSICS.jump);
  const film = buildRecording(source);
  const view = createTimeline(film.frames, film.events);
  const player = new Playhead(view);
  player.seek(at.time - view.start);
  assert.equal(player.sample.phase, 'approach');
  assert.equal(player.sample.vy, at.vy);
  assert.equal(player.sample.vx, at.vx);
});

void test('a cool jump opens on the input and seeking before the flash restores the original dry sky', () => {
  const film = buildRecording(attempt(42));
  const view = createTimeline(film.frames, film.events);
  const player = new Playhead(view);
  assert.equal(player.sample.phase, 'approach');
  assert.equal(player.sample.phaseTime, 0);
  assert.equal(player.sample.weather?.burning, undefined);
  const flash = view.events.find((beat) => beat.sound === 'foley-crack');
  if (!flash) assert.fail('Missing lightning');
  const at = flash.time - view.start;
  const effects = player.seek(at);
  assert.equal(player.sample.weather?.strike, flash.sceneTime);
  assert.deepEqual(
    effects.filter((e) => e.time === flash.time).map((e) => e.sound),
    ['foley-crack', 'foley-xray'],
  );
  assert.deepEqual(hearing(player), [
    'foley-thunder',
    'foley-raspberry',
    'foley-sizzle',
  ]);
  player.seek(at - STEP / 2);
  assert.equal(player.sample.weather?.strike, undefined);
  assert.equal(player.sample.weather?.reversal, undefined);
  assert.equal(player.sample.weather?.soaked, undefined);
  assert.deepEqual(hearing(player).slice(0, 2), ['foley-crack', 'foley-xray']);
});

void test('short misses keep the cough and never invent a jump, singer or bolt', () => {
  for (const stride of [18, 165]) {
    const film = buildRecording(attempt(stride, false));
    const player = new Playhead(createTimeline(film.frames, film.events));
    const opening = stride === 18 ? ['foley-flare'] : [];
    assert.deepEqual(hearing(player), [
      ...opening,
      'foley-oh',
      'foley-concertina',
      'foley-snort',
    ]);
    assert.equal(player.sample.weather?.strike, undefined);
    assert.equal(clipWindow(film, 8).duration, film.duration);
    assert.equal(player.sample.phase, 'landing');
  }
});

void test('a scheduled opening without a storm keeps its run-up, launch and first foley on the replay clock', () => {
  for (const opening of ['cinema', 'bubbles', 'solar'] as const) {
    const film = buildRecording(attempt(18, true, opening));
    const view = createTimeline(film.frames, film.events);
    const player = new Playhead(view);
    assert.equal(player.sample.phase, 'runup', opening);
    assert.equal(player.sample.bill?.opening, opening);
    assert.equal(player.sample.weather, undefined);
    const heard = hearing(player);
    assert.ok(heard.includes('jump'));
    if (opening === 'cinema') assert.equal(heard[0], 'foley-shutter');
    if (opening === 'solar') assert.ok(heard.includes('foley-sizzle'));
    assert.equal(player.sample.phase, 'landing');
  }
});
