import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'pixi.js';
import type { Ability } from '../lib/game/content';
import { stuntArt } from '../lib/game/effects/gear/aerial';
import { billing } from '../lib/game/effects/gear/motion';
import { Players } from '../lib/game/effects/gear/players';
import { MOVES } from '../lib/game/equipment/second';
import { createGame } from '../lib/game/simulation';

function scope(version = 11) {
  const art = new Proxy<Record<string, Texture>>(
    {},
    { get: () => Texture.WHITE },
  );
  const back = new Players(art);
  const front = new Players(art);
  const g = createGame();
  Object.assign(g, {
    phase: 'flight',
    contentVersion: version,
    vy: 300,
    flipActive: true,
  });
  const d = billing(
    { x: 170, y: 320, w: 390, h: 720, zoom: 1, top: 60, bottom: 635 },
    true,
  );
  function paint(
    ability: Ability,
    t: number,
    gap: number,
    y = -64,
    reduced = false,
  ) {
    g.ability = ability;
    g.flipProgress = t;
    g.y = y;
    back.begin(1, false);
    front.begin(1, false);
    stuntArt(back, front, d, g, reduced, d.s.y + gap);
    back.end();
    front.end();
    const low = Math.max(
      back.view.getLocalBounds().maxY,
      front.view.getLocalBounds().maxY,
    );
    return {
      low: low - d.s.y,
      shoe: front.view.children[0]?.y,
      count: back.view.children.length + front.view.children.length,
    };
  }
  return {
    paint,
    dispose: () => {
      back.dispose();
      front.dispose();
    },
  };
}

void test('all aerial tricks tuck in above the road as the tumbling rider lands', (t) => {
  const { paint, dispose } = scope();
  t.after(dispose);
  const cast = Object.keys(MOVES) as Ability[];
  assert.equal(cast.length, 12);
  for (const ability of cast) {
    for (const gap of [18, 46, 74, 106, 170, 212]) {
      for (let i = 1; i < 24; i++) {
        const pose = paint(ability, i / 24, gap);
        assert.ok(pose.count > 0, ability);
        assert.ok(
          pose.low < gap + 0.01,
          ability + ' below floor by ' + (pose.low - gap),
        );
      }
      const still = paint(ability, 0.4, gap, -20, true);
      assert.ok(still.low <= gap + 0.01);
      assert.equal(paint(ability, 0.4, gap, 0).count, 0);
    }
  }
});

void test('the coil shortens as its sneaker plants and opens again on a rewind', (t) => {
  const live = scope(),
    legacy = scope(10);
  t.after(live.dispose);
  t.after(legacy.dispose);
  const airborne = live.paint('spring', 0.49, 300);
  const sole = live.paint('spring', 0.49, 80);
  const legacySole = legacy.paint('spring', 0.49, 80);
  assert.equal(airborne.count, 11);
  assert.equal(sole.count, airborne.count);
  assert.ok(sole.low > 67 && sole.low <= 80);
  assert.ok(legacySole.low > 80);
  assert.ok(airborne.shoe! > sole.shoe! + 45);
  assert.deepEqual(live.paint('spring', 0.49, 300), airborne);
});
