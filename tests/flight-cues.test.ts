import assert from 'node:assert/strict';
import test from 'node:test';
import { GATE } from '../lib/game/catalogue/crew';
import { flightTarget, wingPose } from '../lib/game/crew/staging';
import { PHYSICS } from '../lib/game/simulation';

// Landscape phone, compact portrait and tall portrait just before a centre roll.
const views = [
  {
    w: 667,
    h: 310,
    top: 80,
    bottom: 302,
    x: 323,
    y: 168,
    zoom: 0.54,
    subjectZoom: 0.83,
  },
  {
    w: 320,
    h: 471,
    top: 127,
    bottom: 463,
    x: 118,
    y: 274,
    zoom: 0.52,
    subjectZoom: 0.79,
  },
  {
    w: 390,
    h: 727,
    top: 130,
    bottom: 719,
    x: 143,
    y: 503,
    zoom: 0.63,
    subjectZoom: 0.96,
  },
];

void test('the first guest stays clear of the flying eyes through the roll cue, then meets the pony exactly', () => {
  for (const view of views) {
    for (const remain of [0.56, 0.49, 0.43]) {
      const cue = flightTarget(
        view,
        GATE.first - remain,
        remain,
        PHYSICS.flipTime,
        false,
      );
      assert.equal(cue.open, true);
      const rim = cue.size * 0.72;
      assert.ok(
        cue.x - rim > view.x + 115 * view.subjectZoom,
        view.w + ' at ' + remain,
      );
      assert.ok(cue.x + rim <= view.w);
      assert.ok(cue.y - rim >= view.top && cue.y + rim <= view.bottom);
    }
    const at = flightTarget(view, GATE.first, 0, PHYSICS.flipTime, false);
    assert.equal(at.x, view.x);
    assert.equal(at.y, view.y);
  }
});

void test('the incoming bubble cannot teleport between high and low arcs as the horse passes mid-screen', () => {
  for (const view of views) {
    const middle = (view.top + view.bottom) / 2;
    for (const [reduced, live] of [
      [false, false],
      [false, true],
      [true, true],
    ] as const) {
      const frame = {
        ...view,
        subjectZoom: reduced ? undefined : view.subjectZoom,
      };
      const at = (y: number) =>
        flightTarget(
          { ...frame, y },
          0.72,
          0.53,
          PHYSICS.flipTime,
          reduced,
          live,
        ).y;
      assert.ok(Math.abs(at(middle + 1) - at(middle - 1)) < 4);
    }
  }
});

void test('live guests never mask a reaction until the final swoop, including reduced motion on a phone', () => {
  for (const view of views) {
    for (const reduced of [false, true]) {
      const frame = {
        ...view,
        subjectZoom: reduced ? undefined : view.subjectZoom,
      };
      const scale = frame.subjectZoom ?? frame.zoom;
      for (const remain of [1.1, 0.72, 0.49, 0.34, 0.25, 0.21]) {
        const guest = flightTarget(
          frame,
          GATE.first - remain,
          remain,
          PHYSICS.flipTime,
          reduced,
          true,
        );
        assert.equal(guest.visible, true);
        assert.equal(guest.open, true);
        const rim =
          guest.size *
          0.61 *
          (reduced ? 1 : 1 + (remain / GATE.warning) * 0.55);
        assert.ok(
          guest.x - rim > frame.x + 110 * scale,
          JSON.stringify({ frame, remain, guest, rim }),
        );
        assert.ok(guest.x + rim <= frame.w);
      }
      const contact = flightTarget(
        frame,
        GATE.first,
        0,
        PHYSICS.flipTime,
        reduced,
        true,
      );
      assert.deepEqual([contact.x, contact.y], [view.x, view.y]);
      const hidden = flightTarget(
        frame,
        0,
        Infinity,
        PHYSICS.flipTime,
        reduced,
        true,
      );
      assert.equal(hidden.visible, false);
      assert.equal(hidden.open, false);
      const archive = flightTarget(
        frame,
        0.15,
        1.1,
        PHYSICS.flipTime,
        reduced,
        false,
      );
      assert.equal(archive.open, false);
    }
  }
});

void test('the foremost rider and last passenger stay visible behind the enlarged rump', () => {
  for (const view of views) {
    const rider = wingPose(view, 0, GATE.first, 2, false);
    assert.ok(rider.x + rider.size * 0.25 < view.x - 74 * view.subjectZoom);
    const last = wingPose(view, 5, GATE.first, 2, false);
    assert.ok(last.x >= 8 && last.x < rider.x);
  }
});

void test('the second passenger rounds the returning face on the compact Clock storm shot', () => {
  // 375×667, HUD above and controls below. The X-ray gives way to an
  // extended muzzle whose bottom-right corner reaches (275, 310).
  const view = {
    w: 375,
    h: 570,
    top: 131,
    bottom: 562,
    x: 171,
    y: 272,
    zoom: 0.61,
    subjectZoom: 0.8,
  };
  for (const remain of [1, 0.8, 0.55, 0.33, 0.25]) {
    const guest = flightTarget(
      view,
      GATE.first + GATE.gap - remain,
      remain,
      PHYSICS.flipTime,
      false,
      true,
    );
    const rim = guest.size * 0.605 * (1 + (0.55 * remain) / GATE.warning);
    const distance = Math.hypot(
      Math.max(0, guest.x - 275),
      Math.max(0, guest.y - 310),
    );
    assert.ok(distance > rim, JSON.stringify({ remain, distance, rim }));
  }
});
