import test from 'node:test';
import assert from 'node:assert/strict';
import { Container } from 'pixi.js';
import ghost from '../assets/source-art/wipeouts/rigs/ghost.json';
import { SkeletonPose } from '../lib/game/art/spine/skeleton';
import { Surrender } from '../lib/game/art/spine/surrender';
import { initPhysics } from '../lib/game/crash';
import { sceneRate, stampScore } from '../lib/game/data/motion-clock';
import {
  act,
  applyCrashFrame,
  createGame,
  stepGame,
  STEP,
  type GameState,
} from '../lib/game/simulation';
import {
  afterPerformance,
  bookSpecial,
  performanceAt,
} from '../lib/game/special/repertory';
import { drop } from './support/landing';
import { emptyRoad, openSky } from './support/road';

function stage() {
  const actor = new SkeletonPose(ghost);
  const head = new Container();
  const view = new Surrender({});
  return (s: GameState, gentle = false, reduced = false) => {
    let age: number | undefined;
    view.draw(s, gentle, reduced, 0, head, {
      descent(_, t) {
        age = t;
        actor.apply('descent', t);
      },
    });
    if (age === undefined) return;
    const { angle, y } = actor.bone('prop');
    return { age, angle, y };
  };
}

void test('a late stunt lets the ghost emerge upright, even after seeking past the dive and back', async () => {
  await bookSpecial('crypt');
  const s = createGame();
  Object.assign(s, {
    world: 'crypt',
    phase: 'flight',
    contentVersion: 11,
    reactive: true,
    y: -236,
    vy: 136,
  });
  act(s, 'special');
  stepGame(s);
  stampScore(s, 5);
  const action = performanceAt(s);
  if (!action) assert.fail('missing air performance');
  const end = 5 + action.row.cue.end / 1000;
  const draw = stage();
  const first = { ...s, time: 8, filmTime: end + 0.125 };
  const upright = draw(first);
  assert.ok(upright && Math.abs(upright.angle) < 0.25 && upright.y < -50);
  const diving = draw({ ...first, filmTime: end + 0.5 });
  assert.ok(diving && Math.abs(diving.angle) > Math.PI * 0.75);
  assert.equal(draw({ ...s, filmTime: end - 0.001 }), undefined);
  assert.deepEqual(
    draw({ ...first, time: first.filmTime, sceneTime: 8 }),
    upright,
  );
  assert.equal(draw(first, true), undefined);
  assert.equal(draw(first, false, true), undefined);
  assert.equal(draw({ ...first, vy: 25 }), undefined);
  assert.equal(draw({ ...first, vy: 39 })?.age, 0.125);
  assert.equal(draw({ ...first, y: -33 }), undefined);
  const raw = (s.vy - 26) / 104;
  assert.equal(draw({ ...first, special: undefined })?.age, raw);
  assert.equal(draw({ ...first, contentVersion: 10 })?.age, raw);
});

function woundRun(pressAt: number) {
  const { state, wreck } = drop({ version: 11, world: 'hatchery' });
  openSky(state);
  if (!state.bill) assert.fail('missing ticket');
  state.bill = { ...state.bill, wipeout: 'links' };
  const stages: number[] = [];
  let wall = 0;
  let payoff = 0;
  let reveal: number | undefined;
  try {
    for (let tick = 0; tick < 1080; tick++) {
      if (tick === pressAt) wreck.action('special');
      if (tick % 33 === 14)
        wreck.action(tick % 66 === 14 ? 'primary' : 'secondary');
      wall += STEP / sceneRate(state);
      stepGame(state);
      wreck.step(STEP);
      const frame = wreck.snapshot();
      applyCrashFrame(state, frame);
      stampScore(state, wall);
      const tier = frame.carnage?.wound?.tier;
      for (const event of wreck.drain())
        if (event.sound === 'wipeout-links') payoff++;
      if (!tier || stages.at(-1) === tier) continue;
      stages.push(tier);
      if (tier === 2)
        assert.equal(performanceAt(state)?.row.cue.stage, 'ground');
      if (tier === 3) reveal = afterPerformance(state);
    }
    assert.deepEqual(stages, [1, 2, 3, 4]);
    assert.equal(payoff, 1);
    return reveal ?? assert.fail('missing third wound after the stunt');
  } finally {
    wreck.dispose();
  }
}

void test('the second wound outlasts a long act and the third waits for a real hit', async (t) => {
  emptyRoad(t);
  await Promise.all([initPhysics(), bookSpecial('hatchery')]);
  // At the early angle there is enough damage before the prop clears.
  // Three ticks later the roll misses that hit and earns it on the next arc.
  const early = woundRun(47);
  assert.ok(early >= 0.32 && early < 0.5);
  const late = woundRun(50);
  assert.ok(late > early + 0.3);
});
