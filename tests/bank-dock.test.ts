import test from 'node:test';
import assert from 'node:assert/strict';
import { promptDock } from '../app/arcade/in-field/dock';

void test('the single command sits close to the actor without hiding them or clipping the HUD', () => {
  for (const [w, h, top] of [
    [320, 457, 86],
    [390, 732, 106],
    [568, 219, 74],
    [667, 311, 85],
    [852, 328, 84],
    [820, 435, 107],
    [1024, 578, 112],
    [1280, 619, 132],
    [1920, 950, 128],
    [2560, 1202, 130],
  ] as const) {
    for (const dx of [0.2, 0.33, 0.5, 0.734, 0.89]) {
      for (const dy of [0.23, 0.5, 0.83]) {
        const shot = {
          w,
          h,
          top,
          bottom: h - 34,
          x: w * dx,
          y: h * dy,
          zoom: 0.69,
          loupe: 58,
        };
        for (const ground of [true, false]) {
          const { x, y, size } = promptDock(shot, ground);
          assert.ok(y - size * 0.6 >= top && y + size * 0.6 <= shot.bottom);
          assert.ok(x - size * 3 >= 5 && x + size * 3 <= w - 5);
          const across = Math.max(0, Math.abs(x - shot.x) - size * 3);
          const high = Math.max(0, Math.abs(y - shot.y) - size * 0.6);
          assert.ok(Math.hypot(across, high) > 58);
          assert.ok(Math.hypot(x - shot.x, y - shot.y) < 290);
        }
      }
    }
  }
});
