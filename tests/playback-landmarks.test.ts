import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  type GameEvent,
  type GameState,
} from '../lib/game/game-state';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import type { CrashFrame } from '../lib/game/crash/frame';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { createTimeline, seekReplay } from '../lib/game/playback/timeline';

function flight(time: number): GameState {
  return {
    ...createGame(),
    time,
    phase: 'flight',
    phaseTime: time - 20,
    sceneTime: time - 2,
  };
}

function wreck(time: number, extras: Partial<CrashFrame> = {}): GameState {
  const damage: CrashFrame = {
    time: time - 25,
    bodies: [],
    focusX: 420,
    focusY: -40,
    kicks: 3,
    abilityReady: true,
    abilityAge: 10,
    havoc: 0,
    bossHits: 0,
    caption: 'GOOD AS NEW',
    flash: 0,
    synergy: '',
    ...extras,
  };
  return {
    ...createGame(),
    phase: 'landing',
    time,
    phaseTime: damage.time,
    sceneTime: time - 2,
    wreck: damage,
  };
}

function sound(time: number, text: string): GameEvent {
  return { kind: 'crunch', time, sound: text, x: 300, y: -40 };
}

function cue(kind: CarnageCue['kind'], at: number): CarnageCue {
  return {
    kind,
    id: kind + at,
    seed: 123,
    world: 'farm',
    at,
    x: 300,
    y: -40,
    power: 1,
  };
}

void test('the wreck show can establish delivery, rebound and volunteer landmarks even when audio events are absent', () => {
  const show = crashLineup(boardingOrder('farm', 11));
  const call = {
    ...show,
    calls: 1,
    lastCall: { friend: 'quack' as const, at: 1, bodyId: 17, stampede: false },
  };
  const late = {
    ...call,
    lastTap: { at: 2, index: 0, grade: 'early' as const, x: 14, y: 0 },
  };
  const clean = {
    ...late,
    bounces: 1,
    perfect: 1,
    volunteers: 1,
    lastTap: {
      at: 3,
      index: 0,
      grade: 'perfect' as const,
      volunteer: 'eggatha' as const,
      x: 14,
      y: 0,
    },
  };
  const frames = [
    wreck(25, { show }),
    wreck(26, { show: call }),
    wreck(27, { show: late }),
    wreck(28, { show: clean }),
    wreck(29, { show: clean }),
    wreck(31, { show: clean }),
  ];
  const view = createTimeline(frames, []);
  assert.deepEqual(
    view.landmarks.map((m) => [m.kind, m.time]),
    [
      ['intervention', 1],
      ['rebound', 3],
    ],
  );
  assert.match(view.landmarks[0]?.label ?? '', /St. Quack/);
  assert.match(view.landmarks[1]?.label ?? '', /Eggatha/);
  assert.equal(
    seekReplay(view, 2.99).frame.wreck?.show?.lastTap?.grade,
    'early',
  );
  assert.equal(seekReplay(view, 1).frame.wreck?.show?.lastCall?.bodyId, 17);
  assert.equal(seekReplay(view, 0.5).frame.wreck?.show?.lastCall, undefined);
  assert.deepEqual(createTimeline(frames.slice(-2), []).landmarks, []);
});

void test('event-only older incidents distinguish a horn, crew assist, beat bounce, signature move and real touchdown', () => {
  const events: GameEvent[] = [
    { ...sound(21, 'honk'), kind: 'crew' },
    { ...sound(22, 'join-eggatha'), kind: 'crew' },
    { ...sound(23, 'join-missing'), kind: 'crew' },
    { ...sound(25, 'impact'), kind: 'land' },
    sound(26.5, 'go-flaps'),
    sound(28, 'whoop'),
    sound(29, 'bounce'),
    sound(30, 'honk'),
    sound(31, 'fumble'),
  ];
  const view = createTimeline([flight(20), wreck(25), wreck(32)], events);
  assert.deepEqual(
    view.landmarks.map((m) => [m.time, m.kind]),
    [
      [2, 'crew'],
      [5, 'crash'],
      [6.5, 'intervention'],
      [8, 'rebound'],
      [9, 'rebound'],
      [10, 'ability'],
    ],
  );
  assert.match(view.landmarks[0]?.label ?? '', /Eggatha/);
  assert.match(view.landmarks[2]?.label ?? '', /Sir Flaps/);
  assert.match(view.landmarks[3]?.label ?? '', /perfect/i);
  assert.match(view.landmarks[5]?.label ?? '', /honk/i);
});

void test('semantic boss and finale markers follow recording timestamps, including pauses, instead of local crash seconds', () => {
  const events: GameEvent[] = [
    { ...sound(25, 'crash'), kind: 'land' },
    { ...sound(27, 'nuclear'), carnage: cue('nuclear', 1.72) },
    { ...sound(28.5, 'wet-baler'), carnage: cue('boss', 3.14) },
    { ...sound(30, 'retina-zap'), kind: 'synergy' },
    {
      ...sound(34, 'tissue-stretch'),
      carnage: { ...cue('landing', 8), stage: 0, encore: 1 },
    },
    {
      ...sound(35.1, 'bone-pop'),
      carnage: { ...cue('landing', 9.1), stage: 1 },
    },
    {
      ...sound(36.4, 'wet-baler'),
      carnage: { ...cue('landing', 10.4), stage: 2 },
    },
    {
      ...sound(38.9, 'vacuum-pack'),
      carnage: { ...cue('landing', 12.9), stage: 4 },
    },
  ];
  const view = createTimeline([flight(20), wreck(25), wreck(40)], events);
  assert.deepEqual(
    view.landmarks.map((m) => [m.kind, m.time]),
    [
      ['crash', 5],
      ['ability', 7],
      ['boss', 8.5],
      ['effect', 10],
      ['encore', 14],
      ['encore', 18.9],
    ],
  );
  assert.match(
    view.landmarks.find((m) => m.kind === 'boss')?.label ?? '',
    /boss/i,
  );
  assert.match(
    view.landmarks.find((m) => m.kind === 'effect')?.label ?? '',
    /Eyeballs/,
  );
  assert.equal(view.events[2]?.carnage?.at, 3.14);
});

void test('snapshot-only milestones preserve first boss hit, signature activation and a recorded supporting cast without invention', () => {
  const first = cue('landing', 8);
  first.stage = 0;
  const frames = [
    flight(20),
    wreck(25),
    wreck(27, { bossHits: 1 }),
    wreck(28, { bossHits: 2 }),
    wreck(30, { bossHits: 2, abilityReady: false, abilityAge: 0 }),
    wreck(33, {
      bossHits: 2,
      abilityReady: false,
      carnage: { cues: [first], attachments: [] },
    }),
    wreck(35, {
      bossHits: 2,
      abilityReady: false,
      carnage: { cues: [{ ...first }], attachments: [] },
    }),
  ];
  const view = createTimeline(frames, []);
  assert.deepEqual(
    view.landmarks.map((m) => [m.kind, m.time]),
    [
      ['crash', 5],
      ['boss', 7],
      ['ability', 10],
      ['encore', 13],
    ],
  );
  assert.match(view.landmarks[2]?.label ?? '', /spring/i);
  assert.doesNotMatch(view.landmarks[3]?.label ?? '', /encore/i);
  assert.deepEqual(createTimeline(frames.slice(-1), []).landmarks, []);
  assert.equal(seekReplay(view, 12.99).frame.wreck?.carnage, undefined);
});

void test('dense incidental sounds never bury a boss impact or create stacks of repeated or out-of-range markers', () => {
  const crowd: GameEvent[] = Array.from({ length: 800 }, (_, i) =>
    sound(25 + i * 0.02, 'explosion'),
  );
  const events = [
    ...crowd,
    { ...sound(29.4, 'boom'), carnage: cue('boss', 2.5) },
    sound(29.41, 'kick'),
    sound(29.5, 'kick'),
    sound(24.95, 'go-quack'),
    sound(41.1, 'go-porkchop'),
    { ...sound(35, 'feedback'), kind: 'synergy' as const },
  ];
  const timeline = createTimeline([wreck(25), wreck(41)], events);
  assert.equal(timeline.landmarks.filter((m) => m.kind === 'boss').length, 1);
  assert.equal(
    timeline.landmarks.some((m) => m.kind === 'intervention'),
    false,
  );
  assert.ok(timeline.landmarks.length <= 14);
  assert.equal(
    new Set(timeline.landmarks.map((m) => m.label)).size,
    timeline.landmarks.length,
  );
  for (const [index, mark] of timeline.landmarks.entries()) {
    const previous = timeline.landmarks[index - 1];
    if (previous) assert.ok(mark.time - previous.time >= 0.75);
    assert.ok(mark.time >= 0 && mark.time <= timeline.duration);
  }
  assert.deepEqual(
    createTimeline([wreck(25), wreck(41)], events).landmarks,
    timeline.landmarks,
  );
});

void test('a packed full-cast reel retains every type of stunt instead of spending the entire rail on entrances', () => {
  const friends = boardingOrder('farm', 33).order;
  const events: GameEvent[] = [
    { ...sound(20, 'boing'), kind: 'bounce' },
    { ...sound(21, 'wind'), kind: 'glide' },
    ...friends.map(
      (id, index): GameEvent => ({
        ...sound(22 + index * 1.55, 'join-' + id),
        kind: 'crew',
      }),
    ),
    { ...sound(32, 'land'), kind: 'land' },
    sound(33, 'blackhole'),
    sound(34, 'kick'),
    ...friends.map((id, index) => sound(35 + index * 1.2, 'go-' + id)),
    sound(43, 'whoop'),
    { ...sound(44, 'wet-baler'), carnage: cue('boss', 12) },
    { ...sound(45, 'retina-zap'), kind: 'synergy' },
    {
      ...sound(46, 'vacuum-pack'),
      carnage: { ...cue('landing', 12.9), stage: 4 },
    },
  ];
  const view = createTimeline(
    [flight(20), flight(31), wreck(32), wreck(48)],
    events,
  );
  assert.equal(view.landmarks.length, 14);
  assert.deepEqual(
    new Set(view.landmarks.map((m) => m.kind)),
    new Set([
      'launch',
      'trick',
      'crew',
      'crash',
      'ability',
      'kick',
      'intervention',
      'rebound',
      'boss',
      'effect',
      'encore',
    ]),
  );
});

void test('simulation and crash equipment effects both resurface on their captured frames when a sound log was trimmed', () => {
  const combo = {
    id: 'chorus',
    at: 19,
    kind: 'organ-applause' as const,
    x: 40,
    y: -6,
    vx: 15,
    vy: -40,
    seed: 33,
  };
  const after = { ...combo, id: 'eyes', at: 3, kind: 'retina-zap' as const };
  const frames = [
    flight(20),
    { ...flight(21), combinations: [combo] },
    { ...flight(22), combinations: [combo] },
    wreck(25),
    wreck(28, { combinations: [after] }),
    wreck(29, { combinations: [after] }),
  ];
  const timeline = createTimeline(frames, []);
  assert.deepEqual(
    timeline.landmarks.map((m) => [m.time, m.label]),
    [
      [1, 'Organ Ovation'],
      [5, 'Crash landing'],
      [8, 'Shock & Eyeballs'],
    ],
  );
  assert.equal(seekReplay(timeline, 7.99).frame.wreck?.combinations, undefined);
  assert.deepEqual(seekReplay(timeline, 8).frame.wreck?.combinations, [after]);
  assert.deepEqual(createTimeline(frames.slice(-1), []).landmarks, []);
});
