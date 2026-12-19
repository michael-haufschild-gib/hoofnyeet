import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Texture } from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { paintBackdrop } from '../lib/game/renderer/camera-stage';
import { createGame, TRACK } from '../lib/game/game-state';
import { pile } from './support/marker';

function film(width: number, height: number, version = 10) {
  const s = createGame();
  s.contentVersion = version;
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  const p = r.bgSprites[0];
  Object.assign(r, {
    w: width,
    h: height,
    zoom: 0.9,
    cameraY: -120,
    atmosphere: { view: new Container(), update() {} },
  });
  p.texture = Texture.WHITE;
  const sample = (m: number, after = false, follow = 67) => {
    s.phase = after ? 'landing' : 'flight';
    s.wreck = after ? pile() : null;
    s.distance = m;
    s.flightDistance = after ? 814 : m;
    s.impactX = TRACK.trampoline + 10 * s.flightDistance;
    s.x = s.impactX;
    r.cameraX = TRACK.trampoline + m * 10 + follow;
    paintBackdrop(r, s, s.time, false);
    assert.ok(p.x <= 0 && p.x + p.width >= width, 'no missing scenery');
    return p.x;
  };
  return { sample, r, s, p };
}

void test('the hills keep going the same way through fast flight, impact, transfer and rollout', () => {
  for (const [width, height] of [
    [320, 567],
    [375, 565],
    [667, 258],
    [1440, 720],
    [1200, 1600],
  ] as const) {
    const { sample, r } = film(width, height);
    let previous = sample(0);
    for (let m = 20; m <= 810; m += 10) {
      const x = sample(m);
      assert.ok(x < previous, 'reverse at ' + m);
      previous = x;
    }
    const contact = sample(814);
    assert.equal(sample(814, true, -78), contact);
    const boosted = sample(1564, true);
    const late = sample(2512, true);
    assert.ok(contact - boosted > width * 0.019);
    assert.ok(boosted - late > width * 0.01);
    assert.equal(sample(2512, true, -280), late, 'stationary pile');
    assert.ok(sample(59031, true) < late);
    assert.equal(sample(1564, true), boosted, 'seek');
    r.app.stage.destroy({ children: true });
  }
});

void test('reduced motion steadies the horizon and archived shows still use their original print', () => {
  const { r, sample } = film(320, 460);
  r.reduced = true;
  assert.equal(sample(121), sample(2047, true));
  const old = film(320, 460, 9);
  const x = old.sample(1271, true);
  assert.equal(old.sample(1781, true), x);
  const offset = old.p.width - old.r.w;
  assert.ok(
    Math.abs(x + offset / 2 + Math.sin(old.s.impactX / 4200) * offset * 0.28) <
      1e-6,
  );
  old.r.app.stage.destroy({ children: true });
  r.app.stage.destroy({ children: true });
});
