import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGame,
  type GameEvent,
  type GameState,
} from '../lib/game/game-state';
import {
  advanceTime,
  createTimeline,
  DEFAULT_PLAYBACK_SPEED,
  landmarkTime,
  PLAYBACK_SPEEDS,
  replayPosition,
  seekReplay,
} from '../lib/game/playback/timeline';

function sample(time: number, sceneTime = time): GameState {
  return { ...createGame(), time, sceneTime, phase: 'flight', x: time * 100 };
}

function sound(time: number, id: string, sceneTime?: number): GameEvent {
  return { kind: 'flap', time, sceneTime, id, x: 17, y: -309 };
}

void test('timeline seconds, progress, absolute sample stamps and event cursor all follow the actual retained span', () => {
  const frames = [
    sample(14, 10),
    sample(16, 12),
    sample(16.25, 12),
    sample(18, 13.75),
  ];
  const events = [
    sound(13.4, 'lead'),
    sound(14, 'launch'),
    sound(16, 'a'),
    sound(16, 'b'),
    sound(16.15, 'inside'),
    sound(18, 'finish'),
    sound(19, 'after'),
  ];
  const view = createTimeline(frames, events);
  assert.equal(view.start, 14);
  assert.equal(view.end, 18);
  assert.equal(view.duration, 4);
  assert.deepEqual(replayPosition(view, -99), {
    time: 0,
    at: 14,
    progress: 0,
    duration: 4,
    nextEvent: 2,
  });
  assert.deepEqual(replayPosition(view, 2), {
    time: 2,
    at: 16,
    progress: 0.5,
    duration: 4,
    nextEvent: 4,
  });
  assert.deepEqual(replayPosition(view, 44), {
    time: 4,
    at: 18,
    progress: 1,
    duration: 4,
    nextEvent: 6,
  });
  assert.equal(seekReplay(view, 1).frame.x, 1500);
  assert.equal(seekReplay(view, 2.2).frame.sceneTime, 12);
  assert.equal(seekReplay(view, 4).frame, frames[3]);
  assert.equal(seekReplay(view, 0).frame, frames[0]);
  assert.equal(seekReplay(view, NaN).at, 14);
  assert.equal(seekReplay(view, Infinity).at, 18);
});

void test('backward and repeated seeks restore only living visual events, once, even during a long freeze', () => {
  const frames = [sample(8, 4), sample(10, 6), sample(14, 6), sample(20, 12)];
  const burst = { x: 8, y: -15, vx: 209, vy: -20, angle: 1, power: 2 };
  const beats = [
    sound(7.9, 'expired', 3.9),
    sound(8, 'border', 4),
    { ...sound(9, 'jet', 5), propulsion: burst },
    sound(11, 'later-scene', 7),
    sound(11.5, 'current', 6),
    sound(12, 'same-tick', 6),
    sound(12, 'same-tick-2', 6),
    sound(13, 'future', 6),
  ];
  const saved = structuredClone({ frames, beats });
  const timeline = createTimeline(frames, beats);
  const ending = seekReplay(timeline, 12);
  assert.equal(ending.nextEvent, beats.length);
  assert.deepEqual(ending.effects, []);
  const earlier = seekReplay(timeline, 4);
  assert.deepEqual(
    earlier.effects.map((beat) => beat.id),
    ['border', 'jet', 'current', 'same-tick', 'same-tick-2'],
  );
  assert.equal(earlier.nextEvent, 7);
  assert.equal(earlier.effects[1]?.propulsion, burst);
  assert.deepEqual(
    seekReplay(timeline, 1).effects.map((beat) => beat.id),
    ['expired', 'border', 'jet'],
  );
  assert.deepEqual(seekReplay(timeline, 4), earlier);
  assert.deepEqual({ frames, beats }, saved);
});

void test('old event clocks are normalized without losing identity, exact ordering, recorded effects or flight provenance', () => {
  const frames = [sample(10, 7), sample(10.5, 7), sample(11, 7.5)];
  const first = sound(10.2, 'saved', 6.8);
  const legacy = sound(10.2, 'legacy');
  const events = [
    sound(11, 'finish'),
    first,
    legacy,
    sound(100, 'other-attempt'),
    { ...sound(0, 'untimed'), time: undefined },
    sound(NaN, 'invalid'),
  ];
  const saved = structuredClone(events);
  const timeline = createTimeline(frames, events);
  assert.deepEqual(
    timeline.events.map((e) => e.id),
    ['saved', 'legacy', 'finish'],
  );
  assert.equal(timeline.events[0], first);
  assert.equal(timeline.events[1]?.sceneTime, 7);
  assert.equal(timeline.events[2]?.sceneTime, 7.5);
  assert.equal(replayPosition(timeline, 0.2).nextEvent, 2);
  assert.deepEqual(events, saved);
});

void test('quarter speed through double speed advances recording seconds and handles stalled or invalid control input', () => {
  const timeline = createTimeline([sample(101), sample(111)], []);
  assert.deepEqual(PLAYBACK_SPEEDS, [0.25, 0.5, 0.75, 1, 1.5, 2]);
  for (const speed of PLAYBACK_SPEEDS) {
    const whole = advanceTime(timeline, 1, 2, speed);
    const first = advanceTime(timeline, 1, 0.6, speed);
    const split = advanceTime(timeline, first, 1.4, speed);
    assert.equal(whole, 1 + 2 * speed);
    assert.ok(Math.abs(whole - split) < 1e-10);
  }
  assert.equal(advanceTime(timeline, 1, 2), 1 + 2 * DEFAULT_PLAYBACK_SPEED);
  assert.equal(
    advanceTime(timeline, 1, 2, NaN),
    1 + 2 * DEFAULT_PLAYBACK_SPEED,
  );
  assert.equal(advanceTime(timeline, 1, 2, -1), 1.5);
  assert.equal(advanceTime(timeline, 1, 2, 4), 5);
  assert.equal(advanceTime(timeline, 2, NaN, 1), 2);
  assert.equal(advanceTime(timeline, 2, -0.5, 2), 2);
  assert.equal(advanceTime(timeline, 9.99, 0.1, 2), 10);
});

void test('seeking to a fractional landmark reproduces its exact physics tick even when clock subtraction rounds down', () => {
  const start = 3 / 120,
    when = 11 / 120;
  const frames = [sample(start), { ...sample(when), havoc: 55 }, sample(2)];
  const events: GameEvent[] = [{ ...sound(when, 'land'), kind: 'land' }];
  const timeline = createTimeline(frames, events);
  const time = landmarkTime(timeline, 0, 1);
  assert.equal(time, when - start);
  assert.ok(time + start < when);
  const cut = seekReplay(timeline, time);
  assert.equal(cut.at, when);
  assert.equal(cut.frame.havoc, 55);
  assert.equal(cut.nextEvent, 1);
  assert.equal(cut.effects[0]?.id, 'land');
  assert.equal(seekReplay(createTimeline(frames, []), time).frame, frames[1]);
});

void test('previous and next incident arrows skip the current marker and use edges for footage with no more incidents', () => {
  const frames = [sample(21), sample(31)];
  const events: GameEvent[] = [
    { ...sound(22, 'land'), kind: 'land' },
    { ...sound(25, 'crew'), kind: 'crew', sound: 'join-eggatha' },
    { ...sound(28, 'kick'), kind: 'crunch', sound: 'kick' },
  ];
  const timeline = createTimeline(frames, events);
  assert.equal(landmarkTime(timeline, 0, -1), 0);
  assert.equal(landmarkTime(timeline, 0, 1), 1);
  assert.equal(landmarkTime(timeline, 1, 1), 4);
  assert.equal(landmarkTime(timeline, 4, -1), 1);
  assert.equal(landmarkTime(timeline, 4, 1), 7);
  assert.equal(landmarkTime(timeline, 6.999, 1), 7);
  assert.equal(landmarkTime(timeline, 7, 1), 10);
  assert.equal(landmarkTime(timeline, 10, -1), 7);
  const silent = createTimeline(frames, []);
  assert.equal(landmarkTime(silent, 3, -1), 0);
  assert.equal(landmarkTime(silent, 3, 1), 10);
});

void test('mixed archives use the saved outfit then the latest recorded change without borrowing a future or current costume', () => {
  const frames: GameState[] = [
    sample(11),
    { ...sample(12), outfit: { hat: 'space', ponyId: 'midnight' } },
    sample(13),
    { ...sample(14), outfit: { hat: 'disco', ponyId: 'bubblegum' } },
  ];
  const saved = structuredClone(frames);
  const view = createTimeline(frames, [], {
    hat: 'crown',
    ponyId: 'pistachio',
  });
  assert.deepEqual(seekReplay(view, 3).frame.outfit, frames[3]?.outfit);
  assert.deepEqual(seekReplay(view, 2.5).frame.outfit, frames[1]?.outfit);
  assert.deepEqual(seekReplay(view, 0.5).frame.outfit, {
    hat: 'crown',
    ponyId: 'pistachio',
  });
  assert.equal(
    seekReplay(createTimeline(frames, []), 0.5).frame.outfit,
    undefined,
  );
  assert.deepEqual(
    seekReplay(createTimeline(frames, [], { hat: 'party' }), 0).frame.outfit,
    { hat: 'party', ponyId: 'buttercup' },
  );
  assert.deepEqual(frames, saved);
});

void test('single-pose archives and repeated stamps have stable bounds while empty or reversed footage fails clearly', () => {
  const pose = sample(20);
  const first = { ...pose, x: 0 };
  const view = createTimeline([first, pose], [sound(20, 'squeak')]);
  const cut = seekReplay(view, 20);
  assert.equal(cut.time, 0);
  assert.equal(cut.duration, 0);
  assert.equal(cut.progress, 1);
  assert.equal(cut.frame, pose);
  assert.equal(cut.nextEvent, 1);
  assert.equal(landmarkTime(view, 0, 1), 0);
  assert.equal(advanceTime(view, 0, 1, 1), 0);
  assert.throws(() => createTimeline([], []), /No recorded frames/);
  assert.throws(
    () => createTimeline([pose, sample(18), sample(25)], []),
    /frame times/,
  );
  assert.throws(() => createTimeline([sample(NaN)], []), /frame times/);
});

void test('indexed seeks agree with direct event filtering across a full retained incident with many simultaneous hits', () => {
  const frames = Array.from({ length: 1351 }, (_, i) =>
    sample(5 + i / 30, 2 + i / 30),
  );
  const beats = Array.from({ length: 1500 }, (_, i) => {
    const stamp = Math.floor(i / 3) * 0.1;
    return sound(stamp, String(i), stamp - 3);
  });
  const timeline = createTimeline(frames, beats);
  for (let i = 0; i < 300; i++) {
    const cut = seekReplay(timeline, ((i * 97) % 451) / 10);
    const scene = cut.at - 3;
    const through = beats.filter((e) => (e.time ?? Infinity) <= cut.at);
    assert.equal(cut.nextEvent, through.length);
    const exact = cut.frame.sceneTime ?? scene;
    const seen = through.filter(
      (e) =>
        e.sceneTime !== undefined &&
        e.sceneTime >= exact - 2 &&
        e.sceneTime <= exact,
    );
    assert.deepEqual(
      cut.effects.map((e) => e.id),
      seen.map((e) => e.id),
    );
    assert.ok(Math.abs(exact - scene) < 1e-8);
  }
});
