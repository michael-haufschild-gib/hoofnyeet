import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Mesh, Sprite, Texture, TextureSource, type Container } from 'pixi.js';
import { createGame, type GameState } from '../lib/game/game-state';
import { demise } from '../lib/game/mayhem/massacre/deaths';
import { Massacre } from '../lib/game/mayhem/massacre/massacre';
import { Offcuts } from '../lib/game/mayhem/offcuts';
import frames from '../lib/game/mayhem/frames.json';
import { CURB } from '../lib/game/mayhem/performances';
import type { Casualty } from '../lib/game/mayhem/toll';

const CROWD = ['cowFan', 'goose', 'sheep', 'donut'];
const LENS = {
  w: 1280,
  zoom: 0.5,
  cameraX: 1450,
  reduced: false,
  gentle: false,
  budget: { density: 1 },
};

function props() {
  const art: Record<string, Texture> = {};
  const cells = Object.entries(frames['mayhem-casualties']);
  const sizes = [
    ...cells.map(([key, { width, height }]) => [key, width, height] as const),
    ...CROWD.map((key) => [key, 120, 150] as const),
    ['droplet', 40, 60] as const,
  ];
  for (const [key, width, height] of sizes)
    art[key] = new Texture({ source: new TextureSource({ width, height }) });
  return art;
}

function stage(t: TestContext) {
  const massacre = new Massacre(new Offcuts(props()));
  t.after(() => massacre.dispose());
  const { ground, air, corpses, flyers } = massacre.slab;
  const views = [ground, air, corpses, flyers].map(({ view }) => view);
  const shown = () =>
    views.flatMap((view) => view.children.filter((child) => child.visible));
  return { massacre, shown };
}

function crowd(dead: readonly Casualty[], now: number): GameState {
  const s = createGame();
  s.seed = 719;
  s.time = now;
  s.toll = { from: 0, x: 9e3, at: 0, blast: -1, dead, stops: [] };
  return s;
}

/** Everything a spectator could check about one print. */
function pose(child: Container) {
  const { x, y, rotation, alpha, scale } = child;
  const bends =
    child instanceof Mesh
      ? Array.from<number>(child.geometry.getBuffer('aPosition').data)
      : [];
  // Zero has two signs, which look alike.
  return [x, y, rotation, alpha, scale.x, scale.y, ...bends].map((n) => n + 0);
}

function texture(child: Container) {
  assert.ok(child instanceof Mesh || child instanceof Sprite);
  return child.texture;
}

void test('neighbours never die the same way, and some animals get the death that was drawn for them', () => {
  for (const seed of [1, 719, 4711])
    for (const hot of [undefined, true] as const) {
      const stride = hot ? 3 : 5;
      const seen = new Set<unknown>();
      let before: unknown;
      for (let cell = -30; cell < 90; cell += stride) {
        const act = demise({ cell, at: 0, carry: 900, hot }, 'donut', seed);
        assert.notEqual(act, before, 'seat ' + cell);
        before = act;
        seen.add(act);
      }
      assert.equal(seen.size, hot ? 4 : 7);
      const own = CROWD.slice(0, 3).map((part) =>
        demise({ cell: stride, at: 0, carry: 900, hot }, part, seed),
      );
      assert.equal(new Set(own).size, 3);
    }
});

void test('every death plays in the right place from the first moment on and rewinds to the same picture', (t) => {
  const { massacre, shown } = stage(t);
  for (const hot of [undefined, true] as const)
    for (const part of CROWD)
      for (let cell = 0; cell < 40; cell += hot ? 3 : 5) {
        const dead = [{ cell, at: 2, carry: 1400, hot }];
        const lens = { ...LENS, cameraX: cell * 145 };
        const draw = (age: number) => {
          massacre.draw(lens, crowd(dead, 2 + age), () => part);
          return shown().map(pose);
        };
        assert.equal(draw(-0.01).length, 0, 'still alive');
        for (const age of [0, 0.05, 0.15, 0.25, 0.4, 0.9, 1.8, 6]) {
          const first = draw(age);
          assert.ok(first.length > 0, part + ' vanished at ' + age);
          assert.ok(first.flat().every(Number.isFinite));
          draw(3.3);
          assert.deepEqual(draw(age), first);
        }
        // Whoever is not in the air by the end lies or stands on the road.
        draw(6);
        const low = shown().filter(({ y }) => y > CURB - 140 && y < CURB + 20);
        const gone = shown().filter(({ y }) => y < -900);
        assert.ok(low.length + gone.length > 0, part + ' hangs in the air');
      }
});

void test('a squeamish audience loses nobody and calm motion leaves only a pair of boots', (t) => {
  const { massacre, shown } = stage(t);
  const dead = [10, 13, 15].map((cell) => ({ cell, at: 1, carry: 900 }));
  const s = crowd(dead, 1.6);
  massacre.draw({ ...LENS, gentle: true }, s, () => 'sheep');
  const { sheep } = massacre.slab.offcuts.art;
  assert.deepEqual(shown().map(texture), [sheep, sheep, sheep]);
  assert.ok(shown().every(({ y }) => y < CURB - 200));
  massacre.draw({ ...LENS, reduced: true }, s, () => 'sheep');
  const boots = massacre.slab.offcuts.art['mayhem-boots'];
  assert.deepEqual(shown().map(texture), [boots, boots, boots]);
  const still = shown().map(pose);
  massacre.draw({ ...LENS, reduced: true }, crowd(dead, 9), () => 'sheep');
  assert.deepEqual(shown().map(pose), still);
  massacre.reset();
  assert.equal(shown().length, 0);
});
