import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite } from 'pixi.js';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { modifiers, WORLDS, type WorldId } from '../lib/game/content';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { SCALE } from '../lib/game/crash/stage';
import {
  act,
  createGame,
  startGame,
  stepGame,
  TRACK,
  type GameState,
} from '../lib/game/simulation';
import { stage } from './support/marker';

function falling(world: WorldId = 'farm', disaster = 0) {
  const s = createGame();
  const equipment = ['spring', 'sheepish'];
  Object.assign(s, {
    phase: 'flight',
    phaseTime: 4.35,
    time: 8.33,
    launched: true,
    reactive: true,
    seed: 31,
    disaster,
    world,
    boss: true,
    contentVersion: 11,
    ability: 'spring',
    equipment,
    crew: boardingOrder(world, 31),
    mod: modifiers(equipment, world),
    rings: [0, 1, 2, 3, 4],
    flaps: 2,
    x: TRACK.trampoline + 8021.8,
    y: -85,
    vx: 850,
    vy: 248,
  });
  return s;
}

function finish(s: GameState) {
  let first = s.landingWave?.next;
  let seen = 0;
  for (let i = 0; i < 160 && s.phase === 'flight'; i++) {
    stepGame(s);
    const next = s.landingWave?.next;
    if (!next) continue;
    first ??= next;
    assert.equal(next, first, 'the same arc must keep the same position');
    seen++;
  }
  if (!first || seen < 20) assert.fail('No advance view of the crash');
  assert.equal(s.phase, 'landing');
  assert.equal(s.landingWave, undefined);
  assert.equal(first.x, s.impactStartX);
  assert.equal(first.disaster, s.disaster);
  return {
    ...s,
    phase: 'flight' as const,
    phaseTime: first.due,
    landingWave: { next: first, dropped: 0 },
  };
}

function lineup(r: ReturnType<typeof stage>['r'], s: GameState) {
  const wave = r.waitingProps;
  const preview = finish(s);
  r.world.position.set(900 - preview.landingWave.next.x, 700);
  wave.draw(r, preview);
  const actors = wave.children.filter((p) => p.visible);
  const wreck = new CrashWorld(s);
  try {
    const props = [...wreck.pieces.values()].filter((p) => !p.horse);
    assert.equal(actors.length, props.length);
    for (const [i, p] of props.entries()) {
      const actor = actors[i];
      if (!(actor instanceof Sprite))
        assert.fail('Missing the incoming ' + p.part);
      const at = p.body.translation();
      assert.ok(
        Math.abs(actor.x - wreck.origin - at.x * SCALE) < 0.005,
        p.part,
      );
      assert.ok(Math.abs(actor.y - at.y * SCALE) < 0.005, p.part);
      assert.ok(Math.abs(actor.width - p.w) < 0.005, p.part);
      assert.ok(Math.abs(actor.height - p.h) < 0.005, p.part);
      assert.equal(actor.alpha, 1);
    }
  } finally {
    wreck.dispose();
  }
  wave.draw(r, s);
  assert.equal(wave.visible, false);
  wave.draw(r, preview);
  assert.deepEqual(
    wave.children.filter((p) => p.visible),
    actors,
  );
  return s.disaster;
}

void test('all 96 incoming piles hand their painted positions and fitted sizes directly to physics', async () => {
  await initPhysics();
  const { r } = stage();
  r.w = 2500;
  r.h = 1000;
  for (const { id } of WORLDS) {
    const sets = new Set<number>();
    for (let i = 0; i < 4; i++) sets.add(lineup(r, falling(id, i)));
    assert.equal(sets.size, 4, id);
  }
});

void test('a late flap clears the original pile without towing it down the road', () => {
  const s = falling();
  stepGame(s);
  const first = s.landingWave?.next;
  if (!first) assert.fail('Missing first forecast');
  const oldX = first.x;
  for (let i = 0; i < 9; i++) stepGame(s);
  act(s, 'primary');
  stepGame(s);
  assert.equal(s.landingWave?.missed, first);
  assert.equal(first.x, oldX);
  for (let i = 0; i < 24; i++) stepGame(s);
  assert.equal(s.landingWave?.missed, undefined);
  const next = s.landingWave?.next;
  if (!next) assert.fail('Late flap lost the next hazard');
  assert.ok(next.x > oldX + 24);
  startGame(s);
  assert.equal(s.landingWave, undefined);
});

void test('archived descents keep the original entrance on the first landing tick', () => {
  const s = falling();
  s.contentVersion = 10;
  while (s.phase === 'flight') {
    stepGame(s);
    assert.equal(s.landingWave, undefined);
  }
});
