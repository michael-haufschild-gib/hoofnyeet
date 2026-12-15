import test from 'node:test';
import assert from 'node:assert/strict';
import { CREW, boardingOrder, GATE } from '../lib/game/catalogue/crew';
import { checkRecruitment } from '../lib/game/crew/flight';
import { Playhead } from '../lib/game/playback/player';
import {
  createGame,
  type GameEvent,
  type GameState,
} from '../lib/game/simulation';
import { createTimeline } from '../lib/game/playback/timeline';

function film() {
  const frames = [4, 5, 6, 7].map(
    (t): GameState => ({
      ...createGame(),
      phase: t < 6 ? 'flight' : 'landing',
      distance: (t - 4) * 200,
      time: t,
      sceneTime: t - 1,
    }),
  );
  const events: GameEvent[] = [
    { time: 3.7, kind: 'flap', x: 1, y: 1 },
    { time: 4, kind: 'bounce', x: 1, y: 1 },
    { time: 5, kind: 'crew', sound: 'join-quack', x: 3, y: 0 },
    { time: 6, kind: 'land', x: 4, y: 0 },
    { time: 6, kind: 'crunch', sound: 'kick', x: 4, y: 0 },
    { time: 7, kind: 'ghost', x: 4, y: 0 },
  ];
  return new Playhead(createTimeline(frames, events));
}

void test('the first effect tail is silent and each sound at a frame boundary plays only once', () => {
  const player = film();
  assert.deepEqual(
    player.leadIn().map((e) => e.kind),
    ['flap'],
  );
  assert.equal(player.sample.phase, 'flight');
  const emitted: string[] = [];
  const hear = (e: GameEvent) => {
    emitted.push(e.kind);
  };
  player.advance(1, hear);
  assert.deepEqual(emitted, ['bounce']);
  assert.equal(player.time, 0.75);
  assert.equal(player.sample.distance, 0);
  player.advance(0.5, hear);
  assert.deepEqual(emitted, ['bounce', 'crew']);
  assert.equal(player.sample.distance, 200);
  player.setSpeed(2);
  player.advance(0.5, hear);
  assert.equal(player.sample.phase, 'landing');
  assert.deepEqual(emitted, ['bounce', 'crew', 'land', 'crunch']);
  player.advance(3, hear);
  player.advance(3, hear);
  assert.equal(player.ended, true);
  assert.deepEqual(emitted, ['bounce', 'crew', 'land', 'crunch', 'ghost']);
  assert.equal(player.time, 3);
});

void test('seeking cuts on a cluster of sounds silently and replaying from earlier hears them again', () => {
  const player = film();
  const restore = player.seek(2);
  assert.equal(player.sample.phase, 'landing');
  assert.equal(player.sample.distance, 400);
  assert.deepEqual(
    restore.map((e) => e.kind),
    ['bounce', 'crew', 'land', 'crunch'],
  );
  const emitted: string[] = [];
  const hear = (e: GameEvent) => {
    emitted.push(e.kind);
  };
  player.advance(0.01, hear);
  assert.deepEqual(emitted, []);
  player.seek(1);
  assert.equal(player.sample.distance, 200);
  player.advance(1.5, hear);
  assert.deepEqual(emitted, ['land', 'crunch']);
  player.seek(8);
  assert.equal(player.ended, true);
  assert.equal(player.time, 3);
  assert.equal(player.sample.distance, 600);
  assert.equal(player.speed, 0.75);
  player.setSpeed(500);
  assert.equal(player.speed, 0.75);
  player.setSpeed(0.25);
  player.seek(0);
  player.advance(4, hear);
  assert.equal(player.time, 1);
  assert.deepEqual(emitted, ['land', 'crunch', 'crew']);
});

void test('landmarks name the actual flight crew and stampede from gameplay without multiplying simultaneous calls', () => {
  const crew = boardingOrder('farm', 420);
  const s: GameState = {
    ...createGame(),
    time: 20,
    sceneTime: 18,
    phase: 'flight',
    phaseTime: 0,
    crew,
    flipActive: true,
    flipProgress: 0.55,
  };
  const frames = [{ ...s }];
  const events: GameEvent[] = [{ kind: 'bounce', time: 20, x: 0, y: 0 }];
  for (let i = 0; i < 3; i++) {
    s.phaseTime = GATE.first + i * GATE.gap;
    s.time = 20 + s.phaseTime;
    s.sceneTime = s.time - 2;
    checkRecruitment(s);
    events.push(
      ...s.events.map((e) => ({ ...e, time: s.time, sceneTime: s.sceneTime })),
    );
    s.events = [];
    frames.push({ ...s });
  }
  const saved = structuredClone({ frames, events });
  const player = new Playhead(createTimeline(frames, events));
  const view = player.controls();
  assert.deepEqual(
    view.landmarks.map((m) => m.kind),
    ['launch', 'crew', 'crew', 'crew'],
  );
  for (const [index, mark] of view.landmarks.slice(1).entries()) {
    const friend = crew.order[index];
    if (!friend) throw new Error('Missing expected crew member');
    assert.ok(mark.label.includes(CREW[friend].name));
    player.seek(mark.time);
    assert.equal(player.sample.crew?.last?.friend, friend);
    player.seek(mark.time - 0.001);
    assert.equal(player.sample.crew?.team.length, index);
  }
  assert.match(view.landmarks[3]?.label ?? '', /stampede/i);
  assert.deepEqual({ frames, events }, saved);
  assert.deepEqual(
    createTimeline(frames, []).landmarks,
    view.landmarks.slice(1),
  );
});
