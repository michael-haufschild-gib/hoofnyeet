import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  boardingOrder,
  GATE,
  HOME_TEAM,
  passGate,
  rollWindow,
  untilGate,
} from '../lib/game/catalogue/crew';
import { kitFor } from '../lib/game/catalogue/kits';
import { WORLDS } from '../lib/game/content';
import { routineScore } from '../lib/game/routine';
import {
  act,
  createGame,
  createClock,
  startGame,
  stepGame,
  STEP,
  TRACK,
  PHYSICS,
} from '../lib/game/simulation';

function takeoff() {
  const s = createGame();
  Object.assign(s, {
    phase: 'compression',
    phaseTime: TRACK.compressionTime,
    x: TRACK.trampoline,
    speed: 300,
    quality: 0.91,
  });
  stepGame(s);
  return s;
}

void test('each host leads its own shufflable six-animal lineup on every device', () => {
  const regulars = new Set(WORLDS.slice(0, 6).map((w) => HOME_TEAM[w.id]));
  for (const world of WORLDS) {
    const a = boardingOrder(world.id, 546);
    assert.equal(a.order[0], HOME_TEAM[world.id]);
    const kit = kitFor(world.id);
    if (kit) {
      assert.equal(a.order[0], kit.guest);
      assert.equal(a.order.length, 6);
      assert.equal(new Set(a.order).size, 6);
      assert.ok(a.order.slice(1).every((id) => regulars.has(id)));
    } else assert.deepEqual(new Set(a.order), regulars);
    assert.deepEqual(a, boardingOrder(world.id, 546));
    assert.notDeepEqual(a.order, boardingOrder(world.id, 9653).order);
    assert.ok(!rollWindow(0.9, PHYSICS.flipTime));
    assert.ok(rollWindow(0.3, PHYSICS.flipTime * 0.75));
    assert.ok(!rollWindow(0.63, PHYSICS.flipTime * 0.75));
  }
});

void test('misses break the chain, a centred roll is worth more and a later pass recovers a lost crew member', () => {
  const start = boardingOrder('office', 19);
  const caught = passGate(start, GATE.first, true, 0.05);
  const perfect = passGate(start, GATE.first, true, 0.5);
  const plain = passGate(start, GATE.first, false, 0);
  assert.equal(plain, start);
  assert.equal(perfect.last?.friend, 'honcho');
  assert.ok((perfect.last?.points ?? 0) > (caught.last?.points ?? 0));
  assert.notEqual(
    passGate(start, GATE.first + GATE.grace - 0.01, true, 0.01),
    start,
  );
  const miss = passGate(
    perfect,
    untilGate(1, 0) + GATE.grace + 0.02,
    true,
    0.5,
  );
  assert.equal(miss.streak, 0);
  assert.equal(miss.team.length, 1);
  let crew = miss;
  for (let gate = 2; gate < 12; gate++)
    crew = passGate(crew, untilGate(gate, 0), true, 0.5);
  assert.equal(crew.team.length, 6);
  assert.equal(new Set(crew.team.map(({ friend }) => friend)).size, 6);
  assert.equal(crew.streak, 10);
  assert.equal(crew.high, 10);
  assert.equal(crew.team.filter(({ stampede }) => stampede).length, 2);
  assert.equal(start.team.length, 0);
  assert.equal(perfect.gate, 1);
  assert.equal(perfect.high, 1);
});

void test('an actual bounce opens the gates, pays flair once and records streaks without changing the flight path', () => {
  const s = takeoff();
  assert.ok(s.crew && s.crew.team.length === 0);
  const start = s.crew;
  for (let index = 0; index < 3; index++) {
    while (untilGate(index, s.phaseTime) > 0.425) stepGame(s);
    act(s, 'secondary');
    while (untilGate(index, s.phaseTime) > -0.04) stepGame(s);
    assert.equal(s.crew.gate, index + 1);
    assert.equal(s.crew.last?.perfect, true);
    assert.equal(s.crew.streak, index + 1);
    assert.equal(s.crew.last?.stampede, index === 2);
    assert.ok(s.routine && s.routine.settled === false);
    assert.equal(s.style, routineScore(s.routine));
    assert.equal(
      s.routine.crewPoints,
      s.crew.team.reduce((sum, row) => sum + row.points, 0),
    );
  }
  assert.equal(start.gate, 0);
  assert.equal(start.team.length, 0);
  assert.equal(s.events.filter((e) => e.sound?.startsWith('join-')).length, 3);
  assert.equal(s.events.filter((e) => e.sound === 'stampede').length, 1);
  const roster = s.crew;
  startGame(s);
  assert.equal(s.crew, undefined);
  assert.equal(roster.team.length, 3);
});

void test('the air horn works on empty wings, rewards a tight duet and cannot add lift or be spammed', () => {
  const game = takeoff();
  game.flaps = 0;
  while (untilGate(0, game.phaseTime) > 0.43) stepGame(game);
  act(game, 'secondary');
  while (untilGate(0, game.phaseTime) > 0.13) stepGame(game);
  const { vx, vy } = game;
  for (let i = 0; i < 35; i++) act(game, 'primary');
  assert.equal(game.vx, vx);
  assert.equal(game.vy, vy);
  assert.equal(game.flaps, 0);
  assert.equal(game.events.filter((e) => e.sound === 'honk').length, 1);
  while (game.phaseTime < GATE.first + 0.05) stepGame(game);
  assert.ok(game.crew?.last?.honked);
  assert.equal(game.crew.last.points, 600);
});

void test('crew scores and triggers are identical at 20, 60 and 144 Hz including pauses', () => {
  function fly(fps: number) {
    const s = takeoff();
    const clock = createClock();
    let next = 0;
    for (let frame = 0; frame < fps * 4.5; frame++) {
      clock.advance(s, 1 / fps, () => {
        if (s.phaseTime + STEP > untilGate(next, 0) - 0.43) {
          act(s, 'secondary');
          next++;
        }
      });
      if (frame === fps) {
        const prior = s.crew;
        s.paused = true;
        clock.advance(s, 0.1);
        s.paused = false;
        assert.equal(s.crew, prior);
      }
    }
    assert.equal(s.crew?.team.length, 3);
    return [s.crew, s.style, s.events];
  }
  assert.deepEqual(fly(20), fly(60));
  assert.deepEqual(fly(60), fly(144));
});

void test('a stampede takes two centred catches in the same trio and cannot borrow a centre across a miss', () => {
  function line(progress: number[]) {
    return progress.reduce(
      (crew, position, index) =>
        passGate(
          crew,
          untilGate(index, 0) + (position < 0 ? GATE.grace + 0.01 : 0),
          position >= 0,
          position,
        ),
      boardingOrder('farm', 123),
    );
  }
  const clumsy = line([0.03, 0.99, 0.5]);
  const skilled = line([0.5, 0.93, 0.5]);
  assert.equal(clumsy.team.length, 3);
  assert.equal(clumsy.last?.stampede, false);
  assert.equal(skilled.last?.stampede, true);
  assert.equal(skilled.team[2]?.stampede, true);
  assert.ok((skilled.last?.points ?? 0) > (clumsy.last?.points ?? 0));
  assert.equal(line([0.5, 0.5, -1, 0.03, 0.95, 0.05]).last?.stampede, false);
  assert.equal(line([0.5, 0.5, 0.5, 0.03, 0.95, 0.05]).last?.stampede, false);
});

void test('later encores can upgrade a previously ordinary delivery without moving that passenger or cloning them', () => {
  let crew = boardingOrder('farm', 123);
  for (let i = 0; i < 6; i++)
    crew = passGate(crew, untilGate(i, 0), true, 0.01);
  const first = crew.team;
  for (let i = 6; i < 9; i++) crew = passGate(crew, untilGate(i, 0), true, 0.5);
  assert.equal(crew.team.length, 6);
  assert.equal(first[2]?.stampede, false);
  assert.equal(crew.team[2]?.stampede, true);
  assert.equal(crew.team[2]?.at, first[2]?.at);
  assert.equal(crew.team[2]?.friend, first[2]?.friend);
});

void test('a well-timed trio can outrank a full line of rushed catches with twice as many rolls', () => {
  const crew = boardingOrder('office', 433);
  let rushed = crew;
  let timed = crew;
  for (let i = 0; i < 6; i++) {
    rushed = passGate(rushed, untilGate(i, 0), true, 0.02);
    if (i < 3) timed = passGate(timed, untilGate(i, 0), true, 0.5);
  }
  const sum = (team: typeof crew) =>
    team.team.reduce((total, seat) => total + seat.points, 0);
  assert.equal(sum(rushed), 525);
  assert.equal(sum(timed), 2095);
  assert.ok(sum(timed) > 3 * sum(rushed));
  assert.equal(timed.last?.points, 1380);
});
