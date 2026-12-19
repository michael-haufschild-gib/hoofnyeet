import assert from 'node:assert/strict';
import test from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { quickWorlds } from '../lib/game/campaign';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { modifiers, type WorldId } from '../lib/game/content';
import { TOSS, RIPPLE_GAP } from '../lib/game/crew/rally';
import {
  act,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';

type Approach = 'gallop' | 'rim' | 'green';
interface Start {
  world: WorldId;
  approach: Approach;
  apex: 'rally' | 'witness' | 'shoal';
  seed: number;
  hz: 15 | 60;
  version?: number;
}

function frame(s: GameState, hz: number) {
  for (let i = 0; i < 120 / hz && s.phase !== 'landing'; i++) stepGame(s);
}

// No gallop taps on the last two approaches. The rim catches the near edge
// of the bed on the earliest successful jump frame at 15 Hz.
function run(s: GameState, approach: Approach, hz: number) {
  if (approach === 'gallop' && s.phaseTime + 1e-8 >= s.taps / 5)
    act(s, 'primary');
  const cue = jumpTarget(s);
  const stride = s.speed / hz;
  const centre = Math.min(cue.center, cue.end - s.speed * 0.16);
  const marks = {
    gallop: centre - stride / 2,
    green: cue.start,
    rim: cue.start - 2 * stride,
  };
  if (s.x >= marks[approach]) act(s, 'secondary');
}

function flight(start: Start, input: (s: GameState) => void) {
  const { world, apex, seed, version = 8, hz, approach } = start;
  const s = createGame();
  startGame(s);
  const equipment = ['spring'];
  const rule =
    approach === 'gallop' || apex === 'rally' ? 'one-flap' : 'standard';
  const mod = applyChallenge(modifiers(equipment, world), rule);
  Object.assign(s, {
    world,
    seed,
    reactive: true,
    contentVersion: version,
    phaseTime: 1.45,
    equipment,
    mod,
    flaps: mod.maxFlaps,
    maxFlaps: mod.maxFlaps,
    bill: { opening: 'cinema', apex, finale: 'carriage' },
  });
  for (let i = 0; i < 32 * hz && s.phase !== 'landing'; i++) {
    if (s.phase === 'runup') run(s, approach, hz);
    if (s.phase === 'flight') input(s);
    frame(s, hz);
  }
  assert.equal(s.launched, true, world);
  assert.equal(s.phase, 'landing', world);
  assert.equal(s.failed, false, world);
  return s;
}

function linked(count: number) {
  return (s: GameState) => {
    if (s.flaps) act(s, 'primary');
    else if (!s.flipActive && s.flips < count) act(s, 'secondary');
  };
}

void test('a clean linked triple earns the ballet even at the impact speed of centred catches', () => {
  const high: string[] = [];
  const lost: string[] = [];
  const starts = [8, 10].flatMap((version) =>
    quickWorlds(version).flatMap(({ id: world }) =>
      ([15, 60] as const).map((hz) => ({ version, world, hz })),
    ),
  );
  for (const { version, world, hz } of starts) {
    const start: Start = {
      version,
      world,
      approach: 'gallop',
      apex: 'witness',
      seed: 4,
      hz,
    };
    const two = flight(start, linked(2));
    const three = flight(start, linked(3));
    const last = three.routine?.elements.at(-1);
    assert.equal(last?.trick, 'corkscrew', world);
    assert.equal(last?.clean, true, world);
    assert.equal(last?.chain, 3, world);
    assert.equal(
      two.landing,
      two.impactSpeed > 1130 ? 'accordion' : 'mud',
      world,
    );
    if (three.impactSpeed > 1130) high.push(world);
    if (three.landing !== 'ballet') lost.push([version, world, hz].join('/'));
  }
  assert.ok(high.includes('office'), 'missing hard contact');
  assert.deepEqual(lost, []);
});

// Wait 200 ms after seeing a live pad. No frame-perfect calls or physics edits.
function react() {
  let frames = 0;
  return (open: boolean) => {
    frames = open ? frames + 1 : 0;
    if (frames < 4) return false;
    frames = 0;
    return true;
  };
}

function phone(throwOnGreen = true) {
  const roll = react();
  const wing = react();
  return (s: GameState) => {
    const { primary, secondary } = controlPair(s, false);
    if (roll(!secondary.disabled && secondary.hot)) act(s, 'secondary');
    const style = secondary.detail === 'Flap for style';
    const ready = !primary.disabled && (primary.hot || style);
    if (!wing(ready)) return;
    if (primary.label === 'FLING' && !throwOnGreen) return;
    act(s, 'primary');
  };
}

function verifyCrown(start: Start) {
  const s = flight(start, phone());
  const court = s.crew?.rally;
  if (!court) assert.fail('Missing judges in ' + start.world);
  assert.equal(s.maxFlaps, 1);
  assert.equal(s.flaps, 0);
  assert.ok(s.quality < (start.approach === 'rim' ? 0.01 : 0.2));
  if (!court.shot || court.hits.length !== 3) return false;
  for (const hit of court.hits) {
    const ripple = Math.abs(hit.seat - court.queen) * RIPPLE_GAP;
    assert.ok(hit.at + 1e-8 >= court.shot.at + TOSS + ripple);
  }
  return true;
}

void test('one wing and a waiting horn can reach all three thrones at 15 Hz on real weak jumps', () => {
  const lost: string[] = [];
  for (const { id: world } of quickWorlds(8)) {
    for (const seed of [1, 2, 3]) {
      for (const approach of ['rim', 'green'] as const) {
        if (!verifyCrown({ approach, world, seed, apex: 'rally', hz: 15 }))
          lost.push([world, seed, approach].join('/'));
      }
    }
  }
  assert.deepEqual(lost, []);
});

void test('riding out the turn without a throw cannot win the crown', () => {
  const start: Start = {
    world: 'office',
    seed: 2,
    apex: 'rally',
    hz: 15,
    approach: 'rim',
  };
  const s = flight(start, phone(false));
  assert.equal(s.crew?.rally?.shot, undefined);
  assert.deepEqual(s.crew?.rally?.hits, []);
});

void test('a fourth roll interrupted by impact keeps earlier variety marks and earns no completion bonus', () => {
  const start: Start = {
    world: 'office',
    seed: 4,
    apex: 'witness',
    hz: 60,
    approach: 'gallop',
  };
  const roll = linked(3);
  const s = flight(start, (game) => {
    roll(game);
    if (game.flips === 3 && game.vy > 0 && game.y > -25) act(game, 'secondary');
  });
  const last = s.routine?.elements.at(-1);
  assert.ok(s.impactSpeed > 1130);
  assert.equal(last?.clean, false);
  assert.equal(s.routine?.cleanFinish, false);
  assert.deepEqual([last?.base, last?.bonus, s.routine?.finish], [0, 0, 50]);
  assert.notEqual(s.landing, 'ballet');
});

function lift(reserve: number) {
  const roll = react();
  const dive = react();
  return (s: GameState) => {
    const { primary, secondary } = controlPair(s, false);
    if (roll(!secondary.disabled && secondary.hot)) act(s, 'secondary');
    const ready = dive(primary.label === 'DIVE' && primary.hot);
    if (ready || (s.flaps > reserve && s.flapCooldown <= 0)) act(s, 'primary');
  };
}

void test('a 15 Hz green-edge trot can win the witness and ride each offered fish with a wing in reserve', () => {
  let caught = 0;
  for (const { id: world } of quickWorlds(8)) {
    const start: Start = {
      world,
      approach: 'green',
      apex: 'witness',
      seed: 4,
      hz: 15,
    };
    const witness = flight(start, lift(0));
    assert.equal(witness.crew?.witness?.verdict?.won, true, world);
    for (const seed of [1, 2, 6]) {
      const s = flight({ ...start, apex: 'shoal', seed }, lift(1));
      const fish = s.crew?.fish;
      if (!fish) continue;
      assert.ok(fish.ride && fish.ride.push > 0, world + '/' + seed);
      caught++;
    }
  }
  assert.ok(caught >= 20, 'missing weak-launch shoals');
});

function timedThrow(version: number, approach: Approach) {
  const start: Start = {
    world: 'office',
    seed: 2,
    apex: 'rally',
    hz: 15,
    approach,
    version,
  };
  const taps = [0.8, 1.09, 2.35, 2.75];
  let next = 0;
  return flight(start, (s) => {
    const due = taps[next];
    if (due === undefined || s.phaseTime < due) return;
    act(s, next++ % 2 ? 'primary' : 'secondary');
    assert.equal(s.crew?.rally?.hits.length ?? 0, 0);
  });
}

void test('the same four taps keep the old sweep on v7 and on tall v8 flights', () => {
  const old = timedThrow(7, 'rim');
  const tall = timedThrow(8, 'gallop');
  const short = timedThrow(8, 'rim');
  const hits = (s: GameState) => s.crew?.rally?.hits.map((h) => h.seat);
  assert.deepEqual(hits(old), [1]);
  assert.deepEqual(hits(tall), [1]);
  assert.deepEqual(hits(short), [0, 1, 2]);
});
