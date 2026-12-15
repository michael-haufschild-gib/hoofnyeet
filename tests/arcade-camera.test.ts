import test from 'node:test';
import assert from 'node:assert/strict';
import { frameGame, type CameraFrame } from '../lib/game/camera';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { createGame } from '../lib/game/simulation';

void test('collapsing embeds keep a finite positive lens when safe margins exceed viewport', () => {
  const s = createGame();
  for (const phase of ['title', 'runup', 'flight', 'approach'] as const) {
    s.phase = phase;
    s.x = 740;
    for (const width of [1, 18, 36, 38, 40]) {
      const frame = frameGame(s, width, 9, null, 1 / 60);
      assert.ok(frame.zoom > 0, phase + ' ' + width);
      assert.ok(Number.isFinite(frame.x + frame.y + frame.zoom));
    }
  }
});

void test('a jetstream run leaves room for the next recruit throughout high-speed flight', () => {
  for (const [width, height] of [
    [390, 640],
    [320, 390],
    [853, 220],
    [1254, 625],
  ] as const)
    for (const speed of [500, 940, 1350]) {
      const game = createGame();
      game.phase = 'flight';
      game.crew = boardingOrder('farm', 401);
      game.vx = speed;
      game.y = -200;
      for (const reduced of [true, false]) {
        let previous: CameraFrame | null = null;
        for (let i = 0; i < 245; i++) {
          game.x += speed / 30;
          game.y = -200 - Math.sin(i * 0.013) * 650;
          previous = frameGame(game, width, height, previous, 1 / 30, reduced);
          const x = width / 2 + (game.x - previous.x) * previous.zoom;
          assert.ok(
            x <= width * 0.54 && x >= width * 0.32,
            `${width} ${speed} @${i}: ${x}`,
          );
        }
      }
    }
});
