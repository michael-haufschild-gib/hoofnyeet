import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Container, Sprite, Texture, TextureSource } from 'pixi.js';
import { GearShow } from '../lib/game/effects/gear/stage';
import { survivor } from '../lib/game/effects/sky/cast';
import { ENTRANCE, LAP, suspect } from '../lib/game/effects/sky/flight';
import { opponent } from '../lib/game/effects/sky/interceptors';
import { createGame } from '../lib/game/game-state';
import { frameAtlas, sheets } from '../lib/game/renderer/atlas';
import type { ArcadeShot } from '../lib/game/crew/sightlines';

const portrait: ArcadeShot = {
  w: 390,
  h: 751,
  top: 80,
  bottom: 743,
  x: 181,
  y: 453,
  zoom: 0.63,
  subjectZoom: 0.89,
};

function airborne(t: TestContext) {
  const sheet = new Texture({
    source: new TextureSource({ width: 4096, height: 4096 }),
  });
  const art: Record<string, Texture> = {};
  for (const frames of Object.values(sheets)) frameAtlas(art, frames, sheet);
  const gear = new GearShow(art);
  const frame = {
    world: { x: 42, y: 700 },
    scene: new Container(),
    budget: { density: 1 },
    reduced: false,
    gentle: false,
  };
  const s = createGame();
  s.phase = 'flight';
  s.launched = true;
  s.maxHeight = 32;
  s.y = -320;
  s.seed = 5;
  const sky = () => gear.view.getChildByLabel('sky-disaster');
  function draw(at: number, shot = portrait) {
    s.phaseTime = at;
    gear.draw(frame, s, shot);
    const group = sky();
    return (
      group?.children.flatMap((p) => {
        if (!p.visible || !(p instanceof Sprite)) return [];
        return [
          {
            art: p.texture.label,
            x: group.x + p.x * group.scale.x,
            y: group.y + p.y * group.scale.y,
            width: Math.abs(p.width * group.scale.x),
            height: Math.abs(p.height * group.scale.y),
            angle: p.rotation,
            tint: p.tint,
            alpha: p.alpha,
          },
        ];
      }) ?? []
    );
  }
  t.after(() => {
    gear.dispose();
    frame.scene.destroy();
    for (const tex of Object.values(art)) tex.destroy();
    sheet.destroy(true);
  });
  return { frame, s, gear, sky, draw };
}

void test('the idle flight builds the same pileup after rewind and releases every actor on a cut', (t) => {
  const { gear, sky, s, frame, draw } = airborne(t);
  assert.deepEqual(draw(ENTRANCE), []);
  const first = draw(1.38);
  const cast = sky();
  assert.ok(cast && gear.view.visible && !gear.props.view.visible);
  assert.ok(first.some((item) => item.art === 'upperBite'));
  const pose = draw(3.49);
  assert.ok(pose.some((item) => item.art === 'holyMolar'));
  assert.ok(pose.some((item) => item.art === 'clot'));
  const ids = cast.children.filter((p) => p.visible).map((p) => p.uid);
  assert.deepEqual(draw(1.38), first);
  gear.reset();
  assert.equal(cast.parent, null);
  assert.deepEqual(draw(3.49), pose);
  assert.equal(sky(), cast);
  assert.deepEqual(
    cast.children.filter((p) => p.visible).map((p) => p.uid),
    ids,
  );
  frame.reduced = true;
  assert.deepEqual(draw(3.49), []);
  frame.reduced = false;
  s.contentVersion = 10;
  assert.deepEqual(draw(3.49), []);
  s.contentVersion = 11;
  assert.deepEqual(draw(3.49, { ...portrait, cutaway: 0.25 }), []);
  for (const phase of [
    'runup',
    'approach',
    'compression',
    'landing',
    'results',
  ] as const) {
    s.phase = phase;
    assert.deepEqual(draw(3.49), []);
    assert.equal(gear.view.visible, false);
    assert.equal(cast.parent, null);
  }
});

void test('eight assailants leave different trophies, with a clean Gentle cast and a bounded sprite count', (t) => {
  const { draw, s, frame } = airborne(t);
  const seats = new Set<string>();
  const orders = new Set<string>();
  const gore =
    /^(bone|clot|blood|snotRocket|angrySteak|splinter|droplet|jam|eyeball|eye|brain|ufo|heckleFinger|tongueBed)/;
  for (let seed = 0; seed < 128; seed++) {
    const acts = Array.from({ length: 8 }, (_, i) => suspect(seed, i));
    assert.equal(new Set(acts).size, 8);
    orders.add(acts.join());
    seats.add(survivor(seed, false));
  }
  assert.equal(seats.size, 8);
  assert.ok(orders.size >= 24);
  for (const gentle of [true, false]) {
    frame.gentle = gentle;
    const trophies = new Set<string>();
    for (const density of [0.35, 1]) {
      frame.budget.density = density;
      for (let lap = 0; lap < 8; lap++) {
        const at = lap * LAP + 1.62;
        for (const age of [-0.24, 0.08, 0.3, 0.82]) {
          const pose = draw(at + age);
          const names = pose.map((p) => p.art);
          assert.ok(
            names.includes('tnt') && names.includes(survivor(s.seed, gentle)),
          );
          assert.ok(pose.length <= 40);
          if (gentle) assert.ok(!names.some((name) => name && gore.test(name)));
          if (age === 0.82) {
            const [, rider] = opponent({ seed: s.seed, lap });
            const part = gentle && rider === 'brain' ? 'frosty' : rider;
            assert.ok(names.includes(part));
            trophies.add(part);
          }
        }
      }
    }
    assert.equal(trophies.size, 8);
  }
});

void test('the entering pilot passes to the left of the first grade on short portrait screens', (t) => {
  const { s, draw } = airborne(t);
  for (const seed of [4, 179]) {
    s.seed = seed;
    for (const w of [320, 375, 390]) {
      const h = Math.round(w * 1.54);
      const shot = {
        ...portrait,
        w,
        h,
        bottom: h - 8,
        x: w * 0.48,
        y: h * 0.55,
      };
      for (const time of [1.1, 1.24, 1.42, 1.61]) {
        const head = draw(time, shot).find(
          (p) => p.art === survivor(seed, false),
        );
        if (!head) assert.fail('Lost the pilot to the departing cast');
        assert.ok(head.x > w * 0.4 && head.x < w * 0.735);
      }
    }
  }
});

void test('even at a third collision on a slow phone, the cart and both layers of a live coil fit', (t) => {
  const { draw, s, frame, gear } = airborne(t);
  s.reactive = true;
  s.seed = 1;
  s.ability = 'spring';
  s.flipActive = true;
  s.flipProgress = 0.49;
  s.y = -214;
  frame.budget.density = 0.35;
  const at = LAP * 2 + 1.953;
  const peak = draw(at);
  assert.ok(peak.length <= 36);
  assert.ok(peak.some((p) => p.art === survivor(s.seed, false)));
  assert.ok(peak.some((p) => p.art === 'tnt'));
  const spring = gear.view.getChildByLabel('loose-gear');
  if (!spring) assert.fail('Missing the rear coil');
  assert.equal(spring.children.length, 10);
  assert.equal(gear.props.view.visible, true);
  assert.ok(
    gear.props.view.children.some(
      (p) => p instanceof Sprite && p.texture.label === 'sneaker',
    ),
  );
  s.flipActive = false;
  assert.deepEqual(draw(at), peak);
  assert.equal(spring.children.length, 0);
  assert.equal(gear.props.view.visible, false);
});

void test('on either side of a narrow or wide arc the fuse follows the recorded drop and meets the trailing flank', (t) => {
  const { draw, s } = airborne(t);
  const wide = {
    w: 568,
    h: 261,
    top: 80,
    bottom: 255,
    x: 252,
    y: 168,
    zoom: 0.5,
  };
  for (const shot of [portrait, wide]) {
    for (const seed of [4, 6]) {
      s.seed = seed;
      const fuse = (y: number) => {
        s.y = y;
        const box = draw(4.22, shot).find((p) => p.art === 'tnt');
        if (!box) assert.fail('The pilot lost the fuse before contact');
        return box;
      };
      const high = fuse(-320);
      const chase = fuse(-93);
      const contact = fuse(-1);
      assert.ok(high.y < chase.y && chase.y < contact.y);
      assert.ok(contact.x < shot.x && contact.x > shot.x - 75);
      assert.ok(Math.abs(contact.y - shot.y) < 14);
      assert.deepEqual(fuse(-93), chase);
      assert.deepEqual(fuse(-320), high);
    }
  }
});
