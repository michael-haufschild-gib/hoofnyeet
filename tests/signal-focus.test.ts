import assert from 'node:assert/strict';
import test from 'node:test';
import { followCue } from '../lib/game/crew/sightlines';

void test('wide cues frame the controlled piece through a zoom instead of staying at the edges of the screen', () => {
  for (const [w, h, size] of [
    [864, 460, 86],
    [1024, 635, 105],
    [1280, 615, 114],
    [1512, 820, 132],
    [1920, 942, 136],
    [2560, 1320, 136],
  ] as const) {
    for (const x of [0.33, 0.5, 0.734]) {
      for (const y of [0.29, 0.57, 0.879]) {
        const shot = {
          w,
          h,
          x: x * w,
          y: y * h,
          zoom: 0.35,
          top: 118,
          bottom: h - 40,
          loupe: 64,
        };
        const dock = followCue(shot, size, false, false);
        const right = dock.x + dock.reach;
        const left = dock.x - dock.reach;
        assert.ok(left > size * 0.5 && right < w - size * 0.5);
        assert.ok(
          dock.y >= shot.top + 0.6 * size &&
            dock.y <= shot.bottom - size * 0.53,
        );
        assert.ok(
          Math.min(right - shot.x, shot.x - left) > shot.loupe + 0.51 * size,
        );
        assert.ok(Math.max(right - shot.x, shot.x - left) < 230);
        if (w >= 1200) assert.ok(dock.reach < w * 0.17);
      }
    }
  }
});

void test('once the bathroom wall opens, both live cues flank the bathtub until the tracking shot returns', () => {
  for (const [w, h, size] of [
    [840, 419, 86],
    [1280, 615, 114],
    [1920, 936, 136],
    [2560, 1320, 136],
  ] as const) {
    const base = {
      w,
      h,
      x: 0.677 * w,
      y: 0.71 * h,
      zoom: 0.89,
      top: 108,
      bottom: h - 29,
    };
    const before = followCue(base, size, false, false);
    for (const cutaway of [0.32, 0.54, 0.91]) {
      const during = followCue({ ...base, cutaway }, size, false, false);
      assert.equal(during.x, w / 2);
      assert.ok(during.reach - size * 0.56 >= 0.307 * h);
      assert.ok(during.reach + 0.64 * size < w / 2);
      assert.ok(Math.abs(during.y - h * 0.5) < size * 0.25);
    }
    assert.deepEqual(
      followCue({ ...base, cutaway: 1.24 }, size, false, false),
      before,
    );
  }
});
