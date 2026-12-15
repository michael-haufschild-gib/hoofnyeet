import assert from 'node:assert/strict';
import test from 'node:test';
import { stage } from './support/marker';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';

const samples = [
  // canvas, HUD, caption, body, +/- hit zone on both sides
  [390, 727, 132, 34, 263, 341, 160, 264, 111],
  [320, 471, 129, 44, 215, 231, 127, 215, 101],
  [568, 215, 80, 23, 294, 113, 72, 151, 92],
  [667, 310, 80, 23, 346, 162, 119, 203, 114],
  [1280, 615, 115, 39, 657, 307, 192, 363, 324],
] as const;

void test('the first BOUNCE NOW sits clear of the direct CALL and BOUNCE buttons on either side', () => {
  for (const [
    width,
    height,
    hud,
    caption,
    x,
    y,
    top,
    bottom,
    inset,
  ] of samples) {
    const { r, s, w, paint } = stage();
    try {
      r.w = width;
      r.h = height;
      r.hudInset = hud;
      r.captionInset = caption;
      r.zoom = 0.39;
      r.world.position.set(x - w.focusX * r.zoom, y - w.focusY * r.zoom);
      w.time = 2.39;
      w.kicks = 0;
      w.abilityReady = false;
      w.abilityAge = 2.12;
      w.show = crashLineup(boardingOrder('farm', 1));
      w.show.waiting = [{ friend: 'eggatha', stampede: false }];
      r.cast.buttons = { top, bottom, inset };
      const { timing } = r.cast.encore;
      Object.defineProperties(timing, {
        width: { get: () => 206 * timing.scale.x },
        height: { get: () => 34 * timing.scale.y },
      });
      paint();
      r.cast.draw(r, s);
      assert.equal(timing.text, '1. BOUNCE NOW!');
      assert.equal(timing.visible, true);
      const left = timing.x - timing.width * 0.5,
        right = left + timing.width;
      const high = timing.y - timing.height * 0.5,
        low = high + timing.height;
      const avoids =
        low <= top ||
        high >= bottom ||
        (left >= inset && right <= width - inset);
      assert.equal(
        avoids,
        true,
        JSON.stringify({ width, height, left, right, high, low }),
      );
      assert.ok(timing.width >= 85);
      assert.ok(high >= hud - 1 && low <= height - caption);
    } finally {
      r.app.stage.destroy({ children: true });
    }
  }
});

void test('a live pair of shoulder controls leaves the replay locator lane to action and score text', () => {
  const { r, w, paint } = stage();
  try {
    w.show = crashLineup(boardingOrder('farm', 2));
    w.time = 0.1;
    r.w = 1440;
    r.h = 795;
    r.cast.follow = () => {};
    paint();
    assert.equal(
      r.playerMarker.visible,
      false,
      'STILL YOU should not double STILL ALIVE!',
    );
    assert.equal(r.playerLabel.visible, false);
    assert.ok(r.actors.getChildByLabel('player-silhouette')?.visible);
    w.show.lastTap = { at: 11.15, grade: 'perfect', index: 5, x: 20, y: -31 };
    w.time = 11.23;
    w.kicks = 0;
    assert.deepEqual(w.show.duet, {});
    paint();
    assert.equal(r.playerLabel.text, 'ACE! +100');
    assert.equal(r.playerLabel.visible, true);
    r.cast.follow = undefined;
    w.time = 12.14;
    paint();
    assert.equal(r.playerLabel.text, 'STILL YOU');
    assert.equal(r.playerMarker.visible, true);
  } finally {
    r.app.stage.destroy({ children: true });
  }
});
