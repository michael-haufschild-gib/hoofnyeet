import assert from 'node:assert/strict';
import test from 'node:test';
import { Container } from 'pixi.js';
import {
  BENT_LEG,
  LEG_HIPS,
  LEG_SIZE,
  artFoot,
  heel,
  hoofSupport,
} from '../lib/game/art/geometry';
import { ponyPose } from '../lib/game/art/pose';
import { HOOFBEAT } from '../lib/game/catalogue/encores/runway';
import { sceneRate } from '../lib/game/data/motion-clock';
import { GallopEffects } from '../lib/game/effects/gallop/gallop';
import {
  act,
  createClock,
  createGame,
  PHYSICS,
  startGame,
  STEP,
  TRACK,
  type GameState,
} from '../lib/game/simulation';

const cycle = HOOFBEAT * LEG_HIPS.length;

// Solve each limb in world coordinates, including the current hip pitch.
// A rolling toe may move along the sole while the heel stays planted.
function bearing(s: GameState, contact = { soleX: 0 }) {
  const p = ponyPose(s, s.time);
  const c = Math.cos(p.bodyAngle),
    sn = Math.sin(p.bodyAngle);
  const legs = LEG_HIPS.map(({ key, x, y }, i) => {
    const bend = p.legs[i];
    if (bend === undefined) assert.fail('Missing joint ' + key);
    const folded = p.folded & (1 << i);
    const size = folded ? BENT_LEG : LEG_SIZE;
    const angle = p.bodyAngle + bend;
    const base = x * sn + y * c;
    const depth = artFoot(
      folded ? 'bentLeg' : 'straightLeg',
      size.width,
      size.height,
      angle,
      size.anchorY,
    );
    return {
      key,
      height: base + depth,
      x: s.x + x * c - y * sn - heel(size) * Math.sin(angle),
    };
  });
  const foot = legs.reduce((a, b) => (a.height >= b.height ? a : b));
  const [hind] = legs;
  if (!hind) assert.fail('Missing far hind leg');
  const level = hoofSupport(
    p.legs,
    p.xScale,
    p.yScale,
    p.bodyAngle,
    contact,
    p.folded,
  );
  assert.ok(Math.abs(foot.height - level) < 1e-7, 'sole off the road');
  return {
    ...foot,
    edge: s.x + contact.soleX,
    clearance: level - hind.height,
  };
}

function run() {
  const s = createGame();
  s.phase = 'runup';
  s.taps = 5;
  s.speed = PHYSICS.maxSpeed;
  return s;
}

function range(a: number[]) {
  return Math.max(...a) - Math.min(...a);
}

void test('the loaded forefoot keeps its spark while the far hind leg swings forward', () => {
  const s = run();
  const fx = new GallopEffects({});
  const world = new Container();
  world.addChild(fx);
  try {
    const spark = fx.getChildByLabel('hoof-spark');
    if (!spark) assert.fail('No ground spark');
    const steps = [],
      flashes = [];
    for (let i = 790; i <= 879; i++) {
      s.x = TRACK.start + i / 10;
      const foot = bearing(s, fx);
      fx.draw(s, s.time, world, false, 1, false);
      assert.equal(spark.x + fx.x, foot.edge);
      assert.equal(foot.key, 'frontLeg1', 'stray strike at ' + i / 10);
      assert.ok(
        foot.clearance > 2,
        'far hind toe brushed the track at ' + i / 10,
      );
      steps.push(foot.x);
      flashes.push(spark.x + fx.x);
    }
    assert.ok(range(steps) < 0.5, 'heel slipped ' + range(steps));
    assert.ok(range(flashes) < 2, 'spark jumped ' + range(flashes));
  } finally {
    world.destroy({ children: true });
  }
});

void test('each hoof carries one continuous stance across a four-beat gallop', () => {
  const s = run();
  const stances: { leg: string; heels: number[]; edges: number[] }[] = [];
  for (let i = 0; i <= 20 * cycle; i++) {
    s.x = TRACK.start + i / 10;
    const foot = bearing(s);
    let stance = stances.at(-1);
    if (!stance || stance.leg !== foot.key) {
      stance = { leg: foot.key, heels: [], edges: [] };
      stances.push(stance);
    }
    stance.heels.push(foot.x);
    stance.edges.push(foot.edge);
  }
  const order = LEG_HIPS.map(({ key }) => key);
  assert.deepEqual(
    stances.map((f) => f.leg),
    ['frontLeg2', ...order, ...order],
  );
  for (const f of stances.slice(1, -1)) {
    // Hold for at least eight fixed steps even at the speed cap.
    const travel = (f.heels.length - 1) / 10;
    assert.ok(
      travel > PHYSICS.maxSpeed * 8 * STEP,
      f.leg + ' only held for ' + travel,
    );
    assert.ok(range(f.heels) < 0.6, f.leg + ' heel slid ' + range(f.heels));
    assert.ok(range(f.edges) < 16, f.leg + ' edge slid ' + range(f.edges));
  }
});

void test('even at fifteen hertz every hoof gets a loaded frame on a full sprint', () => {
  for (const hz of [15, 30, 60, 120]) {
    const s = createGame();
    startGame(s);
    s.reactive = true;
    s.phaseTime = 1.45;
    const clock = createClock();
    const seen = new Set<string>();
    let prev: ReturnType<typeof bearing> | undefined,
      peak = 0;
    while (s.phase === 'countdown' || (s.phase === 'runup' && s.x < 860)) {
      if (s.phase === 'runup' && s.phaseTime + 1e-8 >= s.taps / 5)
        act(s, 'primary');
      peak = Math.max(peak, s.speed);
      clock.advance(s, 1 / hz, undefined, sceneRate);
      if (s.x <= 360) continue;
      const now = bearing(s);
      if (prev?.key === now.key)
        assert.ok(
          Math.abs(now.x - prev.x) < 0.6,
          now.key + ' skipped ' + (now.x - prev.x) + ' at ' + hz + ' Hz',
        );
      seen.add(now.key);
      prev = now;
    }
    assert.equal(peak, PHYSICS.maxSpeed);
    assert.equal(seen.size, 4, 'missing support at ' + hz + ' Hz');
  }
});
