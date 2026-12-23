import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Container,
  Mesh,
  Sprite,
  Texture,
  type GenerateTextureOptions,
} from 'pixi.js';
import { initPhysics } from '../lib/game/crash';
import type { Ability } from '../lib/game/content';
import { crashFace, flightFace } from '../lib/game/equipment/expressions';
import { Players } from '../lib/game/effects/gear/players';
import { GearShow } from '../lib/game/effects/gear/stage';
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
  let changes = 0;
  players.view.on('childAdded', () => changes++);
  players.view.on('childRemoved', () => changes++);
  show(55);
  show(60);
  assert.equal(changes, 0);
  assert.equal(show(2).length, 2);
  assert.ok(players.view.children.length <= 34);
  assert.equal(show(0).length, 0);
  assert.equal(players.view.children.length, 0);
  assert.equal(changes, peak.length);
  show(0);
  assert.equal(changes, peak.length);
  assert.deepEqual(
    show(60).map((p) => p.uid),
    peak.map((p) => p.uid),
  );
  assert.equal(show(0).length, 0);
  assert.equal(players.view.children.length, 0);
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

void test('no two performances of one power print the same plate, and each run starts with another', async (t) => {
  await initPhysics();
  const show = new GearShow({});
  t.after(() => show.dispose());
  const { wreck, state } = drop({ ability: 'cod', version: 9 });
  t.after(() => wreck.dispose());
  applyCrashFrame(state, wreck.snapshot());
  const frame = state.wreck;
  if (!frame) assert.fail('Expected a landing');
  const scene = new Container();
  const lens = { world: { x: 0, y: 0 }, reduced: false, gentle: false };
  const punch = (n: number, seed: number) => {
    const gearCues = Array.from({ length: n }, (_, i) => {
      return { item: 'cod' as const, at: i, intensity: 1, points: 0 };
    });
    const s = { ...state, seed, wreck: { ...frame, time: n - 0.8, gearCues } };
    show.draw({ ...lens, scene, budget: { density: 1 } }, s, shot);
    const plate = show.view.getChildByLabel('power-cod', true);
    if (!(plate instanceof Mesh) || !plate.visible) assert.fail('No plate');
    return Number(plate.shader?.resources.projectionInk.uniforms.uPaper[3]);
  };
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => punch(n, 8)),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    [4, 5, 6, 7].map((seed) => punch(1, seed)),
    [0, 1, 2, 3],
  );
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

void test('a spray outside the lens leaves room for the next burst, including mirrored, stretched and rotating corners', (t) => {
  const p = new Players({ orb: Texture.WHITE });
  t.after(() => p.dispose());
  const paint = (screen?: typeof shot) => {
    p.begin(0.35, false, 0, screen);
    for (let i = 0; i < 64; i++) {
      p.print('orb', -1000, 42, 50, i);
      p.strip(62, -93, 71, 2, i, 0xffffff, 1);
    }
    p.print('orb', -20, 10, 32, Math.PI / 4);
    p.print('orb', shot.w + 33, 120, 20, 0, 1, -2, 0.5);
    p.print('orb', 10, -46, 48, 0.01, 1, 1, 2);
    p.strip(73, shot.h + 21, 47, 6, Math.PI / 2, 0xffffff, 1);
    p.print('orb', -23, -24, 40, 1);
    p.print('orb', shot.x, shot.y, 16);
    p.end();
    return p.view.children.filter((c) => c.visible);
  };
  const cast = paint(shot);
  assert.deepEqual(
    cast.map((c) => c.x),
    [-20, shot.w + 33, 10, 73, shot.x],
  );
  const ids = cast.map((c) => c.uid);
  const local = paint();
  assert.equal(local.length, 38);
  assert.equal(local[0]?.x, -1000);
  assert.deepEqual(
    paint(shot).map((c) => c.uid),
    ids,
  );
  assert.equal(paint({ ...shot, w: 40, h: 32 }).length, 2);
});
