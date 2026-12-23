import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { DOMAdapter, Graphics, Sprite, Texture } from 'pixi.js';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { KITS, type KitWorld } from '../lib/game/catalogue/kits';
import { CarnageBrush } from '../lib/game/effects/slapstick/carnage-brush';
import { CarnageEffects } from '../lib/game/effects/slapstick/carnage-effects';
import { createGame } from '../lib/game/game-state';

function stage(t: TestContext) {
  t.mock.method(DOMAdapter.get(), 'createCanvas', () => ({
    getContext: () => null,
    dispatchEvent: () => true,
    width: 8,
    height: 8,
  }));
  const keys = [
    'eye',
    'heart',
    'bone',
    'cheese',
    'pastry',
    ...Object.values(KITS).flatMap((kit) => Object.values(kit)),
  ];
  const art = Object.fromEntries(
    keys.map((key) => [
      key,
      new Texture({ source: Texture.WHITE.source, label: key }),
    ]),
  );
  const fx = new CarnageEffects(art);
  t.after(() => {
    fx.dispose();
    fx.front.destroy({ children: true });
    fx.behind.destroy({ children: true });
    for (const tex of Object.values(art)) tex.destroy(false);
  });
  const pool = fx.front.getChildByLabel('carnage-sprite-pool', true);
  const ink = fx.front.getChildByLabel('animated-mouths-and-machinery', true);
  if (!pool || !(ink instanceof Graphics))
    assert.fail('Missing production carnage layers');
  const cue: CarnageCue = {
    id: 'local-act',
    at: 1,
    world: 'reef',
    kind: 'confetti',
    x: 3200,
    y: -25,
    seed: 31,
    power: 1.5,
    special: 400,
    bodyId: 32,
  };
  const shot = {
    cameraX: 3200,
    zoom: 0.64,
    w: 320,
    h: 568,
    world: { x: -1888, y: 450 },
    budget: { density: 1 },
    gentle: false,
    reduced: false,
  };
  const game = createGame();
  game.phase = 'landing';
  game.wreck = {
    time: 1,
    focusX: 3200,
    focusY: -25,
    focusId: 32,
    bodies: [],
    kicks: 0,
    abilityReady: false,
    abilityAge: 0,
    havoc: 400,
    bossHits: 0,
    caption: '',
    synergy: '',
    carnage: { cues: [cue], attachments: [] },
  };
  const actors = () =>
    pool.children.filter((p): p is Sprite => p.visible && p instanceof Sprite);
  function draw(age: number) {
    game.world = cue.world;
    if (!game.wreck) assert.fail('Missing confetti frame');
    game.wreck.time = cue.at + age;
    fx.update(game, shot);
    return actors().map((p) => [
      p.texture.label,
      p.x,
      p.y,
      p.rotation,
      p.alpha,
      p.width,
    ]);
  }
  return { cue, shot, draw, fx, ink, actors };
}

void test('an earned signature throws only local souvenirs on eighteen distinct replayable paths', (t) => {
  const { cue, shot, draw, fx, ink, actors } = stage(t);
  const paths = new Set<string>();
  for (const world of Object.keys(KITS) as KitWorld[]) {
    cue.world = world;
    cue.special = 400;
    shot.cameraX = cue.x;
    shot.reduced = shot.gentle = false;
    shot.budget.density = 1;
    const receipt = structuredClone(cue);
    assert.deepEqual(draw(-0.01), []);
    const before = draw(0.41);
    const crowd = actors();
    assert.ok(crowd.length <= 9 && crowd.length >= 5);
    const keys = crowd.map((p) => p.texture.label);
    const kit = KITS[world];
    for (const name of [kit.prop, kit.bonus, kit.cargo])
      assert.ok(keys.includes(name), world + ' missing ' + name);
    assert.ok(
      keys.includes('eye') || keys.includes('heart'),
      world + ' missing silly bits',
    );
    assert.ok(
      ink.context.instructions.length > 0 &&
        ink.context.instructions.length < 10,
    );
    assert.ok(
      crowd.every((p) => Math.abs(p.x - cue.x) < 200 && p.y < 0 && p.y > -250),
    );
    paths.add(JSON.stringify(crowd.map((p) => [p.x, p.y])));
    draw(1.38);
    assert.equal(actors().length, 0, world + ' kept tossing');
    draw(0.83);
    assert.deepEqual(draw(0.41), before);
    assert.deepEqual(cue, receipt);
    shot.gentle = true;
    draw(0.41);
    assert.ok(
      actors().every(
        (p) => !['eye', 'heart', 'bone'].includes(p.texture.label ?? ''),
      ),
    );
    shot.budget.density = 0.55;
    assert.ok(draw(0.41).length <= 4);
    shot.reduced = true;
    const held = draw(0.28);
    assert.ok(held.length > 0 && held.length <= 2);
    assert.deepEqual(draw(0.59), held);
    assert.equal(ink.context.instructions.length, 0);
    shot.cameraX += 1000;
    assert.deepEqual(draw(0.41), []);
    assert.equal(fx.stats().allocatedSprites, 192);
  }
  assert.equal(paths.size, Object.keys(KITS).length);
});

void test('other confetti cues keep their original nine-piece anatomy burst and reset releases it', (t) => {
  const { cue, draw, actors, ink, fx } = stage(t);
  for (const world of ['reef', 'farm', 'afterlife'] as const) {
    cue.special = undefined;
    cue.world = world;
    draw(0.41);
    assert.deepEqual(
      actors().map((p) => p.texture.label),
      ['bone', 'eye', 'bone', 'eye', 'bone', 'eye', 'bone', 'eye', 'bone'],
    );
    assert.equal(ink.context.instructions.length, 0);
    fx.reset();
    assert.equal(actors().length, 0);
  }
});

void test('idle tableaux park their unused sprites and can immediately draw a full crowd again', () => {
  const brush = new CarnageBrush({ eye: Texture.WHITE });
  const cast = [...brush.pool];
  function pose(count: number) {
    brush.rewind();
    for (let i = 0; i < count; i++)
      assert.equal(brush.art('eye', i, 0, 10), cast[i]);
    brush.hideUnused();
    const visible = brush.actors.children.filter((actor) => actor.visible);
    assert.equal(visible.length, count);
    for (const [i, sprite] of visible.entries()) assert.equal(sprite, cast[i]);
  }
  pose(192);
  pose(2);
  assert.ok(brush.actors.children.length <= 32);
  pose(188);
  brush.releaseAll();
  assert.equal(brush.actors.children.length, 0);
  assert.ok(cast.every((s) => !s.visible && !s.destroyed));
  pose(192);
  pose(8);
  pose(0);
  assert.equal(brush.actors.children.length, 0);
  pose(8);
  brush.dispose();
  brush.actors.destroy({ children: true });
  assert.ok(cast.every((s) => s.destroyed));
  assert.equal(Texture.WHITE.destroyed, false);
});
