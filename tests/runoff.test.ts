import assert from 'node:assert/strict';
import test from 'node:test';
import type { Texture } from 'pixi.js';
import { puddles, Runoff } from '../lib/game/effects/splatter/runoff';
import { createGame, type GameState } from '../lib/game/game-state';
import type { Stop } from '../lib/game/mayhem/route';
import { SEAT_SPACING } from '../lib/game/mayhem/toll';
import { withMediumPrecision } from './support/medium-precision';

const stop: Stop = { slot: 1, venue: 'dinner', x: 4000, sky: false };
const hit = { at: 10, y: -20, vx: 1200, vy: 0 };

/** A ride past one building and a row of spectators. */
function ride(now: number): GameState {
  const dead = [6, 7, 8, 26, 27, 40]
    .map((cell, i) => ({ cell, at: 9 + i * 0.4, carry: 900 }))
    .filter(({ at }) => at <= now);
  return {
    ...createGame(3),
    phase: 'landing',
    seed: 77,
    sceneTime: now,
    toll: {
      from: 0,
      x: 0,
      at: 0,
      blast: 0,
      dead,
      stops: [now < hit.at ? stop : { ...stop, hit }],
    },
  };
}

const places = (s: GameState) =>
  puddles(s).map(({ x, seed, wide }) => [x, seed, wide].join('/'));

void test('a puddle stays where somebody died however many follow, and a rewind takes it back', () => {
  const early = places(ride(9.3));
  assert.deepEqual(early.length, 1);
  assert.equal(puddles(ride(9.3))[0]?.x, 6 * SEAT_SPACING);
  const late = places(ride(14));
  assert.ok(early.every((place) => late.includes(place)));
  assert.equal(new Set(late).size, late.length);
  assert.deepEqual(places(ride(9.3)), early);
  assert.deepEqual(places(ride(8.9)), []);
});

void test('the wrecked building drowns the small puddles of the spectators in front of it', () => {
  const near = puddles(ride(14)).filter(({ x }) => Math.abs(x - stop.x) < 400);
  assert.equal(near.length, 1);
  assert.ok((near[0]?.wide ?? 0) > 200);
});

void test('Buttercup only leaves a puddle where a hard hit happens close to the road', () => {
  const s = ride(8);
  const cue = (x: number, y: number, grade: 1 | 2 | 3, kind = 'impact') => ({
    id: 'cue-' + x,
    kind,
    at: 1,
    x,
    y,
    seed: x,
    power: 1,
    world: s.world,
    contact: { grade, nx: 0, ny: -1, speed: 9, slide: 0 },
  });
  Object.assign(s, {
    wreck: {
      time: 3,
      carnage: {
        cues: [
          cue(100, -20, 3),
          cue(200, -20, 1),
          cue(300, -400, 3),
          cue(400, 0, 2),
          cue(500, 0, 3, 'confetti'),
        ],
      },
    },
  });
  assert.deepEqual(
    puddles(s).map(({ x }) => x),
    [100, 400],
  );
});

void test('Gentle keeps the road clean and reduced motion shows a finished, resting puddle', (t) => {
  const art: Record<string, Texture> = {};
  const runoff = new Runoff(art);
  t.after(() => runoff.dispose());
  const lens = {
    w: 1280,
    zoom: 0.6,
    cameraX: stop.x,
    reduced: false,
    gentle: true,
    budget: { density: 1 },
  };
  const wet = (settings: typeof lens, s: GameState) => {
    withMediumPrecision(() => runoff.draw(settings, s));
    const sheets = runoff.view.children[0]?.children ?? [];
    return sheets
      .filter((sheet) => sheet.visible)
      .map(({ x, y, width, height }) => [x, y, width, height].map(Math.round));
  };
  assert.deepEqual(wet(lens, ride(12)), []);
  const wild = { ...lens, gentle: false };
  assert.notDeepEqual(wet(wild, ride(12)), wet(wild, ride(10.3)));
  const calm = { ...wild, reduced: true };
  const still = wet(calm, ride(10.3));
  assert.equal(still.length, 1);
  assert.deepEqual(wet(calm, ride(10.6)), still);
});
