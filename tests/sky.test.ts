import test from 'node:test';
import assert from 'node:assert/strict';
import { placeCloud, projectSocket } from '../lib/game/weather/framing';
import { weatherLight, elapsed } from '../lib/game/weather/clock';

void test('the cloud has room for its hat, the timing prompt and a separate landing on the left', () => {
  for (const [w, h, hud] of [
    [320, 471, 128],
    [390, 727, 131],
    [667, 310, 80],
    [1280, 615, 114],
    [844, 307, 93],
    [295, 206, 63],
    [1920, 888, 100],
    [296, 673, 116],
  ] as const) {
    for (const age of [0, 1.4, 2, 3.7, 4.9, 12]) {
      for (const airborne of [false, true]) {
        const { x, y, width, height } = placeCloud(
          w,
          h,
          hud,
          age,
          airborne ? 1 : 0,
        );
        assert.ok(x - width * 0.5 >= 0);
        assert.ok(x + width * 0.5 < w);
        assert.ok(y - height * 0.5 >= Math.min(hud * 0.68, h * 0.14));
        assert.ok(y + height * 0.5 < h * 0.61);
        if (airborne) assert.ok(x < w * 0.42);
      }
    }
  }
});

void test('daylight recovers after the deluge, even at an arbitrary replay cut', () => {
  const fair = { since: 1 };
  const struck = { ...fair, burning: 2, strike: 6, soaked: 7 };
  assert.equal(weatherLight(undefined, 3), 0);
  assert.equal(weatherLight(fair, 0), 0);
  assert.ok(weatherLight(fair, 3) < weatherLight(struck, 5));
  assert.equal(weatherLight(struck, 6), 1);
  assert.equal(weatherLight(struck, 11), 0);
  assert.equal(elapsed(100, undefined), -1);
  assert.equal(elapsed(1, 1), 0);
});

void test('bolt and moustache follow articulated sockets during squash and full rotation', () => {
  const rig = {
    x: 500,
    y: -320,
    scale: { x: 1.45, y: 0.6 },
    rotation: Math.PI * 0.5,
  };
  const world = { x: -33, y: 60 };
  const p = projectSocket(
    world,
    1.25,
    rig,
    { x: 12, y: 21, rotation: Math.PI },
    8,
    -2,
  );
  assert.ok(Math.abs(p.x - (-33 + (500 - 23 * 0.6) * 1.25)) < 1e-5);
  assert.ok(Math.abs(p.y - (60 + (-320 + 4 * 1.45) * 1.25)) < 1e-5);
  assert.equal(p.angle, Math.PI * 1.5);
});
