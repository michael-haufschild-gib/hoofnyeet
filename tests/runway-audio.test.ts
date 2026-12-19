import test from 'node:test';
import assert from 'node:assert/strict';
import { HOOFBEAT } from '../lib/game/catalogue/encores/runway';
import { createGame, type GameState } from '../lib/game/game-state';
import { Playhead } from '../lib/game/playback/player';
import { createTimeline, PLAYBACK_SPEEDS } from '../lib/game/playback/timeline';
import { studio } from './support/studio';

async function runway() {
  const { audio, context } = await studio();
  audio.music = false;
  const gallop = context.createBuffer(1, 72000, 48000);
  Object.assign(audio, { buffers: new Map([['gallop', gallop]]) });
  const state = createGame();
  state.phase = 'runup';
  state.speed = 250;
  state.filmTime = 0;
  function tap() {
    audio.event({ kind: 'tap', x: state.x, y: 0 });
  }
  function advance(seconds: number) {
    context.advance(seconds);
  }
  return { audio, context, state, tap, advance, gallop };
}

void test('holding Run for a second gives every press one attack and clears room for the jump', async () => {
  const { audio, context, state, tap, advance } = await runway();
  const attacks = [];
  let peak = 0;
  for (let i = 0; i < 11; i++) {
    const before = context.starts.length;
    tap();
    audio.tick(state);
    attacks.push(context.starts.length - before);
    peak = Math.max(peak, context.live().length);
    advance(0.092);
    state.x += HOOFBEAT;
  }
  assert.deepEqual(
    { attacks, peak, ringing: context.live().length },
    {
      attacks: Array(11).fill(1),
      peak: 1,
      ringing: 0,
    },
  );
  audio.dispose();
});

void test('paced play and recorded pictures plant a foot on each visible stride, with no catch-up burst', async () => {
  for (const recorded of [false, true]) {
    const { audio, context, state, advance } = await runway();
    if (recorded) state.sceneTime = 0;
    const origin = state.x;
    const hear: number[] = [];
    for (const steps of [0, 0, 0.9, 1, 1.9, 2, 6.2, 6.2, 7]) {
      state.x = origin + steps * HOOFBEAT;
      audio.tick(state);
      hear.push(context.starts.length);
      advance(0.25);
    }
    assert.deepEqual(hear, [1, 1, 1, 2, 2, 3, 4, 4, 5]);
    audio.dispose();
  }
});

void test('the four feet keep their different attacks, even with decoder lead-in and a fresh seek', async () => {
  for (const lead of [0.011, 0.024]) {
    const { audio, context, gallop, state, tap, advance } = await runway();
    // Measured peak positions relative to the first clop of gallop.mp3.
    const attacks = [0, 0.062, 0.102, 0.135, 0.723, 0.767, 1.069, 1.126];
    const pcm = gallop.getChannelData();
    for (const at of attacks)
      pcm[Math.round((lead + at) * gallop.sampleRate)] = -0.5;
    const offsets = new Set<number>();
    for (let i = 0; i < 4; i++) {
      tap();
      const source = context.starts[i] ?? assert.fail('Missing hoof attack');
      const start = source.offset - lead;
      const span = (source.stopAt - source.at) * source.playbackRate.value;
      const heard = attacks.filter((at) => at >= start && at < start + span);
      assert.equal(heard.length, 1);
      const delay = (heard[0] ?? Infinity) - start;
      assert.ok(
        delay >= 0.001 && delay <= 0.005,
        'short lead into intact attack',
      );
      assert.ok(span - delay >= 0.025, 'keep the body of the clop');
      offsets.add(source.offset);
      advance(0.15);
      state.x += HOOFBEAT;
    }
    assert.equal(offsets.size, 4);
    audio.reset();
    state.x -= 2 * HOOFBEAT;
    tap();
    assert.equal(context.starts[4]?.offset, context.starts[2]?.offset);
    audio.dispose();
  }
});

void test('a press on a fresh plant lifts that same attack and releases it before the next stride', async () => {
  const { audio, context, state, tap, advance } = await runway();
  audio.tick(state);
  const hoof = context.starts[0]?.output?.gain;
  if (!hoof) assert.fail('Missing footfall');
  const automatic = Math.max(...hoof.targets);
  assert.ok(automatic > 0);
  advance(0.006);
  tap();
  tap();
  assert.equal(context.starts.length, 1);
  const accent = Math.max(...hoof.targets);
  assert.ok(accent > 1.4 * automatic && accent < 0.25);
  assert.equal(hoof.ramps.at(-1)?.value, 0);
  advance(0.07);
  assert.equal(context.live().length, 0);
  advance(0.09);
  state.x += HOOFBEAT;
  audio.tick(state);
  assert.equal(context.starts.length, 2);
  audio.dispose();
});

void test('a runway tap and a comic stampede can share the recording without shortening the joke', async () => {
  const { audio, context, tap, advance, gallop } = await runway();
  audio.event({ kind: 'crunch', sound: 'gallop', x: 90, y: 0 });
  tap();
  assert.equal(context.starts.length, 2);
  advance(0.09);
  assert.equal(context.live().length, 1);
  assert.equal(context.live()[0]?.buffer, gallop);
  assert.equal(context.live()[0]?.offset, 0);
  audio.dispose();
});

function heldRun(state: GameState, steps: number) {
  const frames = Array.from({ length: 12 }, (_, i) => ({
    ...state,
    time: i * 0.092,
    sceneTime: i * 0.15,
    x: state.x + i * steps * HOOFBEAT,
  }));
  const events = frames.map(({ x, y, time, sceneTime }) => ({
    kind: 'tap' as const,
    x,
    y,
    time,
    sceneTime,
  }));
  return createTimeline(frames, events);
}

void test('each recorded press at a foot plant stays a single strike across replay speeds and clip cadence', async () => {
  const { audio, context, state, advance } = await runway();
  const timeline = heldRun(state, 1);
  for (const speed of PLAYBACK_SPEEDS) {
    const first = context.starts.length;
    const player = new Playhead(timeline);
    player.setSpeed(speed);
    audio.reset();
    audio.seekMusic(speed);
    while (!player.ended) {
      player.advance(1 / 30, (event) => audio.event(event));
      audio.tick(player.sample);
      assert.ok(context.live().length <= 2);
      advance(1 / 30);
    }
    assert.equal(
      context.starts.length - first,
      timeline.events.length,
      speed + '×',
    );
  }
  audio.dispose();
});

void test('two presses under the same foot vary slightly in pitch and repeat exactly on playback', async () => {
  const { audio, context, state, tap, advance } = await runway();
  tap();
  advance(0.092);
  state.x += HOOFBEAT * 0.4;
  tap();
  const first = context.starts[0]?.playbackRate.value ?? 0;
  const next = context.starts[1]?.playbackRate.value ?? 0;
  const change = Math.abs(next - first);
  assert.ok(change > 0.01 && change < 0.06);
  audio.reset();
  tap();
  assert.equal(context.starts[2]?.playbackRate.value, next);
  audio.dispose();
});

void test('quarter-speed film keeps a held Run accent when the foot crosses between presses', async () => {
  const { audio, context, state, advance } = await runway();
  const timeline = heldRun(state, 1.35);
  const player = new Playhead(timeline);
  player.setSpeed(0.25);
  audio.seekMusic(player.speed);
  while (!player.ended) {
    player.advance(1 / 30, (event) => audio.event(event));
    audio.tick(player.sample);
    advance(1 / 30);
  }
  assert.equal(context.starts.length, timeline.events.length);
  audio.dispose();
});
