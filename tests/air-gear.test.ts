import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  createGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';

function high(...equipment: string[]) {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    launched: true,
    x: 12000,
    y: -225,
    vx: 400,
    vy: -100,
    flaps: 2,
    maxFlaps: 2,
    equipment,
  });
  return s;
}

function launch(quality: number, ...gear: string[]) {
  const s = high(...gear);
  Object.assign(s, { phase: 'compression', phaseTime: 1, quality, speed: 200 });
  stepGame(s);
  return s;
}

void test('a clean jump doubles the swarm. Descending doubles a sneeze. Chilli doubles it again', () => {
  const sting = (q: number) => launch(q, 'bees').vx - launch(q).vx;
  assert.ok(sting(0) > 0);
  assert.equal(sting(1), 2 * sting(0));
  function flap(vy: number, ...gear: string[]) {
    const s = high(...gear);
    s.vy = vy;
    act(s, 'primary');
    return s;
  }
  const basic = flap(-100);
  const kick = flap(-100, 'sneeze').vx - basic.vx;
  assert.ok(kick > 0);
  assert.equal(flap(10, 'sneeze').vx - basic.vx, 2 * kick);
  const hot = flap(10, 'sneeze', 'pepper');
  assert.equal(hot.vx - basic.vx, 4 * kick);
  assert.deepEqual(
    hot.gearCues?.map((c) => c.item),
    ['sneeze'],
  );
  const before = hot.gearCues;
  act(hot, 'primary');
  assert.equal(hot.gearCues, before);
  hot.flapCooldown = 0;
  act(hot, 'primary');
  assert.deepEqual(
    before?.map((c) => c.item),
    ['sneeze'],
  );
  assert.deepEqual(
    hot.gearCues?.map((c) => c.item),
    ['sneeze', 'sneeze', 'pepper'],
  );
  assert.ok(flap(-100, 'udder').vy < basic.vy);
});

void test('the kidney only fires once and whole milk pushes higher', () => {
  const velocities = [high(), high('balloon'), high('balloon', 'udder')].map(
    (s) => {
      s.vy = -0.1;
      stepGame(s);
      const first = s.vy;
      s.vy = -0.1;
      for (let i = 0; i < 18; i++) stepGame(s);
      assert.ok(s.vy > 0);
      return first;
    },
  );
  const [a, b, c] = velocities;
  assert.ok(
    a !== undefined &&
      b !== undefined &&
      c !== undefined &&
      a > 0 &&
      b < 0 &&
      c < b,
  );
});

function close(s: GameState, flips: number) {
  Object.assign(s, { flips, flipActive: true, flipProgress: 0.999 });
  stepGame(s);
  return s;
}

void test('the wig rewards a double roll, the whisk pays four times, credit begins on completion', () => {
  for (let i = 0; i < 6; i++) {
    const s = close(high('wig', 'beater'), i);
    const plain = close(high(), i);
    assert.equal(s.vy < plain.vy, i === 1);
    assert.equal(s.vx > plain.vx, i < 4);
    assert.equal(s.flips, i + 1);
  }
});

void test('a caught passenger delivers Cupid’s push, a missed one does not', () => {
  function ride(rolling: boolean, ...gear: string[]) {
    const s = high(...gear);
    s.crew = boardingOrder('farm', 1);
    s.phaseTime = GATE.first;
    s.flipProgress = 0.51;
    s.flipActive = rolling;
    stepGame(s);
    assert.equal(s.crew?.team.length, Number(rolling));
    return s.vx;
  }
  assert.ok(ride(true, 'cupid') > ride(true));
  assert.equal(ride(false, 'cupid'), ride(false));
});
