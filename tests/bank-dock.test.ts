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

void test('the same instruction holds its flank when the rolling horse crosses centre', () => {
  const shot = {
    w: 568,
    h: 255,
    top: 80,
    bottom: 224,
    zoom: 0.326,
    x: 282,
    y: 155,
    face: { left: 249, top: 114, right: 305, bottom: 166 },
  };
  const before = promptDock(shot, false);
  const after = promptDock({ ...shot, x: 286, y: 158 }, false);
  assert.ok(before.x + 3 * before.size < shot.face.left);
  assert.ok(Math.abs(after.x - before.x) < 8);
  assert.ok(before.size >= 18);
});

void test('the long desktop key stays clear of the swinging jaw without pulsing with the magnifier', () => {
  const shot = {
    w: 1366,
    h: 658,
    top: 120,
    bottom: 610,
    zoom: 1.36,
    x: 1010,
    y: 442,
    face: { left: 894, top: 170, right: 1143, bottom: 419 },
  };
  const dock = promptDock(shot, false);
  assert.ok(dock.x + 3.09 * dock.size <= shot.face.left - 7);
  assert.ok(dock.size >= 35);
  assert.equal(dock.size, promptDock({ ...shot, zoom: 0.72 }, false).size);
});

void test('a short portrait window keeps one line above the bounce and outside the judges', () => {
  const shot = {
    w: 320,
    h: 353,
    top: 80,
    bottom: 312,
    zoom: 0.64,
    x: 160,
    y: 234,
  };
  for (const top of [116, 106, 104.4, 112]) {
    const face = { left: 83, top, right: 203, bottom: 226 };
    const { x, y, size } = promptDock({ ...shot, face }, false);
    assert.ok(size >= 18);
    assert.ok(y - size / 2 >= shot.top);
    assert.ok(y + size / 2 <= face.top - 4);
    assert.ok(x + 3.09 * size < 272);
  }
});

void test('a live command moves to the other side of her face, or below, rather than across a speech balloon', () => {
  const shot = {
    w: 1280,
    h: 640,
    top: 90,
    bottom: 600,
    zoom: 0.8,
    x: 700,
    y: 330,
    face: { left: 640, top: 250, right: 780, bottom: 390 },
  };
  const usual = promptDock(shot, false);
  assert.ok(usual.x < shot.face.left);
  const speech = { left: 330, right: 620, top: 280, bottom: 370 };
  const moved = promptDock({ ...shot, speech }, false);
  assert.ok(moved.x - moved.size * 1.9 > shot.face.right);
  assert.equal(moved.y, usual.y);
  assert.equal(moved.size, usual.size);
  const far = { left: 20, right: 180, top: 100, bottom: 160 };
  assert.deepEqual(promptDock({ ...shot, speech: far }, false), usual);
  const edge = {
    ...shot,
    x: 1120,
    face: { left: 1060, top: 250, right: 1200, bottom: 390 },
    speech: { left: 750, right: 1040, top: 280, bottom: 370 },
  };
  const under = promptDock(edge, false);
  assert.ok(under.y - under.size * 0.4 > edge.speech.bottom);
  assert.ok(under.x < edge.face.left);
});
