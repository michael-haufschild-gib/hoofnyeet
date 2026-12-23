import assert from 'node:assert/strict';
import test from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { eventCast } from '../lib/game/acts/casting';
import { aimAt } from '../lib/game/catalogue/encores/banking';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { modifiers, type Ability, type WorldId } from '../lib/game/content';
import { newRun } from '../lib/game/run';
import {
  STEP,
  applyCrashFrame,
  createGame,
  land,
  startGame,
} from '../lib/game/simulation';
import { drop } from './support/landing';
import { emptyRoad } from './support/road';

// Same approach and opening combination as the browser bank exercise.
// These landings include a reversal, a possession and the office mincer.
function pile(world: WorldId, ability: Ability, seed: number) {
  const s = createGame();
  startGame(s);
  const run = newRun('quick', seed);
  Object.assign(run, { world, ability, attempt: 1 });
  const equipment = [ability];
  Object.assign(s, {
    world,
    ability,
    seed,
    equipment,
    mod: modifiers(equipment, world),
    bill: eventCast(run),
    crew: boardingOrder(world, seed),
    disaster: seed % 4,
    contentVersion: 11,
    reactive: true,
    launched: true,
    x: 7587,
    vx: 798,
    vy: 339,
  });
  land(s);
  const w = new CrashWorld(s);
  const until = (time: number) => {
    while (w.elapsed < time - 1e-8 && !s.wreck?.show?.stomp) {
      w.step(STEP);
      w.drain();
      s.time += STEP;
      applyCrashFrame(s, w.snapshot());
    }
  };
  const tap = (pad: 'primary' | 'secondary' | 'special') => {
    w.action(pad);
    applyCrashFrame(s, w.snapshot());
  };
  const marks: number[] = [];
  const play = (escape?: 'special' | 'secondary') => {
    for (let i = 0; i < 10; i++) {
      const bank = w.snapshot().show?.bank;
      if (!bank) assert.fail('Missing bank');
      until(aimAt(bank));
      if (w.snapshot().show?.stomp) break;
      marks.push(w.focus.translation().x);
      tap('primary');
      if (i === 0) {
        until(w.elapsed + 0.21);
        tap('secondary');
        until(w.elapsed + 0.21);
        tap('primary');
        tap('secondary');
      }
      if (i === 7 && escape) {
        until(w.elapsed + 0.225);
        tap(escape);
      }
    }
    return w.snapshot();
  };
  return { play, w, marks };
}

void test('playing through a backward spill earns the next bounce even behind the distance record', async (t) => {
  await initPhysics();
  for (const [world, ability, seed] of [
    ['reef', 'spring', 762474081],
    ['clock', 'spring', 693531668],
    ['aviary', 'ghost', 3540708291],
  ] as const) {
    const { w, play } = pile(world, ability, seed);
    t.after(() => w.dispose());
    const frame = play();
    assert.equal(frame.show?.bounces, 10, world);
    assert.equal(frame.show?.stomp, undefined, world);
  }
});

void test('the office mincer cannot steal the ninth bounce and both extra moves add travel', async (t) => {
  await initPhysics();
  let unassisted = 0;
  for (const escape of [undefined, 'special', 'secondary'] as const) {
    const { w, play, marks } = pile('office', 'dynamite', 1529055702);
    t.after(() => w.dispose());
    const frame = play(escape);
    // The same contacts used to block the eighth bounce completely.
    // Measure the lead at the next input, before it adds another kick.
    const travel = (marks[8] ?? NaN) - (marks[7] ?? NaN);
    assert.ok(travel > 1, 'still pinned under the mincer');
    if (!escape) unassisted = travel;
    else assert.ok(travel > unassisted, escape);
    assert.equal(frame.show?.bounces, 10, escape);
    assert.equal(frame.show?.stomp, undefined, escape);
  }
});

// An impact just before the horse settles can send her back along the
// track. The next prop sends her forward again, short of her old record.
for (const [world, seed] of [
  ['nebula', 6],
  ['chapel', 20],
] as const)
  void test(`a late collision in ${world} completes its arc before the automatic shoe`, async (t) => {
    await initPhysics();
    emptyRoad(t);
    const { wreck } = drop({
      version: 11,
      quality: 1,
      speed: 308,
      world,
      seed,
      ability: 'blackhole',
      impact: { vx: 1340, vy: 323, disaster: 2 },
    });
    t.after(() => wreck.dispose());
    let furthest = 0,
      retreat = Infinity;
    while (wreck.elapsed < 10) {
      const { x } = wreck.focus.translation();
      furthest = Math.max(x, furthest);
      if (furthest - x > 5) retreat = Math.min(retreat, x);
      if (wreck.snapshot().show?.stomp) {
        const v = wreck.focus.linvel();
        assert.ok(Math.hypot(v.x, v.y) < 4, 'the horse is still moving fast');
        assert.ok(x > retreat + 2 && x < furthest, 'second ricochet');
        return;
      }
      wreck.step(STEP);
      wreck.drain();
    }
    assert.fail('the wreck never stopped');
  });
