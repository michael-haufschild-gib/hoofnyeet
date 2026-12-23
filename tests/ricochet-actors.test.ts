import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { frames } from '../lib/game/effects/deluge/ink';
import { Players } from '../lib/game/effects/gear/players';
import { FluidPool } from '../lib/game/effects/splatter/pool';
import { collide, type KnockPose } from '../lib/game/effects/ricochet/actors';
import { frameAtlas, sheets } from '../lib/game/renderer/atlas';
import { withMediumPrecision } from './support/medium-precision';

const acts = {
  keys: ['grand', 'holyMolar'],
  chop: ['porkchopFace', 'angrySteak'],
  teeth: ['upperBite', 'harp'],
  parade: ['stamp', 'honchoWing'],
  pulse: ['heartPilot', 'heart'],
  haunt: ['grave', 'breaker'],
  brawl: ['haymaker', 'heckleFinger'],
  optic: ['eyeball', 'optic'],
  wool: ['panicWool', 'pancake'],
  pastry: ['pastry', 'overEasy'],
  orchestra: ['tuba', 'drumstick'],
} satisfies Record<KnockPose['role'], [string, string]>;

const roles = Object.keys(acts) as KnockPose['role'][];
const hit = {
  x: 172,
  y: 176,
  cx: 140,
  cy: 176,
  angle: 0.2,
  nx: 1,
  ny: 0,
  age: 0.21,
  power: 0.83,
};

function pose(role: KnockPose['role']): KnockPose {
  return {
    role,
    x: 111,
    y: 145,
    size: 80,
    angle: 1.1,
    age: 1.3,
    vx: -231,
    vy: -38,
    floor: 230,
    seed: 147,
  };
}

function stage(t: TestContext, extras = true) {
  const sheet = new Texture({
    source: new TextureSource({ width: 4096, height: 4096 }),
  });
  const art: Record<string, Texture> = {};
  for (const cells of Object.values(sheets)) frameAtlas(art, cells, sheet);
  if (extras) frameAtlas(art, frames(), sheet);
  const back = new Players(art);
  const front = new Players(art);
  const wet = new FluidPool(1);
  t.after(() => {
    wet.dispose();
    back.dispose();
    front.dispose();
    for (const cell of Object.values(art)) cell.destroy();
    sheet.destroy(true);
  });
  return (p: KnockPose, gentle = false, density = 1) => {
    back.begin(density, gentle);
    front.begin(density, gentle);
    wet.begin();
    withMediumPrecision(() => collide(back, front, wet, p));
    wet.end();
    back.end();
    front.end();
    return [back, front].flatMap((layer) =>
      layer.view.children.flatMap((s) => {
        if (!(s instanceof Sprite) || !s.visible) return [];
        return [
          {
            key: s.texture.label,
            x: s.x,
            y: s.y,
            a: s.rotation,
            w: s.width,
            h: s.height,
            front: layer === front,
          },
        ];
      }),
    );
  };
}

void test('all eleven props wait for real contact and rewind to their mounted cast', (t) => {
  const draw = stage(t);
  for (const role of roles) {
    const [body, result] = acts[role];
    const p = pose(role);
    const missed = draw(p);
    assert.ok(
      missed.some((s) => s.key === body),
      role,
    );
    assert.ok(
      missed.every((s) => !s.front && s.key !== result),
      role,
    );
    assert.deepEqual(draw({ ...p, hit: { ...hit, age: -0.01 } }), missed);
    const struck = draw({ ...p, hit });
    assert.ok(
      struck.some((s) => s.key === result),
      role,
    );
    assert.ok(struck.length <= 15, role);
    assert.deepEqual(draw(p), missed);
    assert.deepEqual(draw({ ...p, hit }), struck);
  }
});

void test('the mounted riders and spray stay with the world contact during recoil and settle on the road', (t) => {
  const draw = stage(t);
  const p = { ...pose('parade'), hit };
  const chips = draw(p).filter((s) => s.front);
  assert.ok(chips.some((s) => s.key === 'honchoWing'));
  assert.ok(chips.some((s) => s.key === 'ink-paper'));
  assert.deepEqual(
    draw({ ...p, x: p.x + 130, y: p.y - 50, angle: -3 }).filter((s) => s.front),
    chips,
  );
  const late = draw({ ...p, hit: { ...hit, age: 0.92 } }).filter(
    (s) => s.front,
  );
  assert.ok(
    late.length > 0 && late.every((s) => s.y <= p.floor && s.y > p.floor - 30),
  );
  assert.equal(
    draw({ ...p, hit: { ...hit, age: 1.1 } }).filter((s) => s.front).length,
    0,
  );
});

void test('fallback art keeps the payload on low density and Gentle substitutes clean pieces', (t) => {
  const draw = stage(t, false);
  const gore =
    /artery|blood|clot|bone|heart$|drumstick|eye|steak|cavity|harp|ribs|droplet|jam|sausage|heckleFinger|splinter/i;
  for (const role of roles) {
    const p = { ...pose(role), hit };
    const low = draw(p, false, 0.35);
    assert.ok(low.length <= 12 && low.some((s) => s.front), role);
    const quiet = draw(p, true);
    assert.ok(quiet.length <= 10 && quiet.some((s) => s.front), role);
    assert.ok(
      quiet.every((s) => s.key === 'keyHeart' || (s.key && !gore.test(s.key))),
      role,
    );
  }
  assert.ok(draw({ ...pose('optic'), hit }).some((s) => s.key === 'bloodshot'));
  assert.ok(
    draw({ ...pose('teeth'), hit }).some((s) => s.key === 'littleRibs'),
  );
});
