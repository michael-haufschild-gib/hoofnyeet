import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Mesh,
  Sprite,
  type Container,
  type GenerateTextureOptions,
} from 'pixi.js';
import { initPhysics } from '../lib/game/crash';
import type { Ability } from '../lib/game/content';
import { crashFace, flightFace } from '../lib/game/equipment/expressions';
import { Players } from '../lib/game/effects/gear/players';
import { PLATES } from '../lib/game/effects/gear/plates';
import { billing, hasPlate } from '../lib/game/effects/gear/motion';
import { applyCrashFrame, createGame } from '../lib/game/simulation';
import { theatre } from './renderer-theatre';
import { drop } from './support/landing';
import { until } from './support/encore';

const shot = {
  w: 390,
  h: 844,
  top: 106,
  bottom: 690,
  x: 207,
  y: 329,
  zoom: 0.18,
  loupe: 63,
};

void test('a burst leaves no idle crowd attached, and a reverse seek reuses the entire cast in order', () => {
  const players = new Players({});
  function show(count: number) {
    players.begin(1, false);
    for (let i = 0; i < count; i++) players.strip(i, 0, 6, 8, 0, 0xffdf3b, 1);
    players.end();
    return players.view.children.filter((item) => item.visible);
  }
  const peak = show(60);
  assert.equal(peak.length, 60);
  assert.equal(show(2).length, 2);
  assert.ok(players.view.children.length <= 34);
  assert.deepEqual(
    show(60).map((p) => p.uid),
    peak.map((p) => p.uid),
  );
  assert.equal(show(0).length, 0);
  players.dispose();
  assert.ok(peak.every((p) => p.destroyed));
});

function snapshot(view: Container) {
  const actors = view.getChildByLabel('loose-gear');
  if (!actors) assert.fail('Expected a crew stage');
  return actors.children.flatMap((child) =>
    child.visible && child instanceof Sprite
      ? [
          {
            texture: child.texture.uid,
            alpha: child.alpha,
            x: child.x,
            y: child.y,
            rotation: child.rotation,
            w: child.width,
            h: child.height,
            tint: child.tint,
          },
        ]
      : [],
  );
}
void test('each new power submits a single private plate. Discard interrupted proof and leave the actor clear on a reverse seek', async (t) => {
  await initPhysics();
  const { r, restore, files } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const gear = r.gearShow;
  if (!gear) assert.fail('Expected a landing power');
  const { renderer } = r.app;
  const print = renderer.generateTexture.bind(renderer);
  let warms = 0;
  t.mock.method(
    renderer,
    'generateTexture',
    (options: GenerateTextureOptions) => {
      const probe = options.target;
      if (probe instanceof Mesh && probe.shader?.resources.projectionInk)
        warms++;
      return print(options);
    },
  );
  let n = 0;
  for (const id of Object.keys(PLATES)) {
    if (!hasPlate(id)) assert.fail('Unplayable plate ' + id);
    const ability: Ability = id;
    const { wreck, state } = drop({
      ability,
      version: 9,
      passives: ['molar', 'valve', 'hatch'],
    });
    try {
      await r.prepareLevel(
        'farm',
        'buttercup',
        undefined,
        id,
        undefined,
        state.bill,
        state.equipment,
      );
      gear.prepare(renderer, id);
      assert.equal(warms, ++n);
      until(wreck, 0.2);
      wreck.action('primary');
      until(wreck, 0.41);
      applyCrashFrame(state, wreck.snapshot());
      gear.draw(r, state, shot);
      const plate = gear.view.getChildByLabel('power-' + id, true);
      assert.ok(plate instanceof Mesh && plate.visible);
      const pose = snapshot(gear.view);
      assert.ok(pose.length > 4);
      for (const actor of pose) {
        assert.ok(
          Number.isFinite(
            actor.x + actor.y + actor.rotation + actor.w + actor.h,
          ),
        );
        assert.ok(actor.alpha > 0 && actor.alpha <= 1);
      }
      const proof = r.scene.children[0];
      assert.ok(proof instanceof Mesh && proof.shader === plate.shader);
      assert.ok(proof.x + 0.5 * proof.scale.x < 0);
      gear.draw(r, state, { ...shot, cutaway: 0.12 });
      assert.equal(gear.view.visible, false);
      assert.equal(proof.destroyed, true);
      gear.draw(r, state, shot);
      assert.deepEqual(snapshot(gear.view), pose);
      r.reduced = true;
      gear.draw(r, state, shot);
      assert.equal(plate.visible, false);
      assert.equal(snapshot(gear.view).length, 1);
      r.reduced = false;
      r.reset();
      assert.equal(gear.view.visible, false);
    } finally {
      wreck.dispose();
    }
  }
  gear.prepare(renderer, 'cod');
  assert.equal(warms, 6);
  restore();
  gear.prepare(renderer, 'cod');
  assert.equal(warms, 7);
  r.dispose();
  assert.equal(gear.view.destroyed, true);
  assert.equal(files.releases.closed, files.releases.read);
});

void test('expressions track perfect catches and defence of the accumulated charge. Gentle plays without exposed organs', async () => {
  const s = createGame();
  Object.assign(s, { phase: 'flight', vy: 180 });
  assert.equal(flightFace(s), 'wailFace');
  await initPhysics();
  const { wreck } = drop({ version: 9 });
  try {
    until(wreck, 0.68);
    const opening = wreck.snapshot();
    assert.equal(crashFace(opening, false), 'springFace');
    assert.equal(crashFace(opening, true), 'wailFace');
    for (const at of [1, 2.2, 3.43]) {
      until(wreck, at);
      wreck.action('primary');
    }
    until(wreck, 3.73);
    wreck.action('secondary');
    const payout = wreck.snapshot();
    assert.equal(crashFace(payout, false), 'shadesFace');
    assert.equal(crashFace(payout, true), 'shadesFace');
    assert.equal(crashFace(opening, false), 'springFace');
  } finally {
    wreck.dispose();
  }
});

void test('the target for a signature is in screen pixels, independent of camera scale', () => {
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [667, 375],
    [390, 844],
    [1366, 768],
    [2560, 1440],
  ] as const) {
    const base = {
      ...shot,
      w,
      h,
      top: h * 0.14,
      bottom: h * 0.79,
      x: w * 0.58,
      y: h * 0.34,
      loupe: undefined,
    };
    const hero = billing(base, false);
    assert.ok(hero.size >= 87 && hero.px >= 74);
    assert.ok(hero.ax > 0 && hero.ax < w);
    assert.ok(hero.ay > base.top && hero.ay < base.bottom);
    assert.equal(billing({ ...base, zoom: 1.2 }, false).size, hero.size);
  }
});
