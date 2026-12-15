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
    const at = (y: number) =>
      flightTarget({ ...view, y }, 0.72, 0.53, PHYSICS.flipTime, false).y;
    assert.ok(Math.abs(at(middle + 1) - at(middle - 1)) < 4);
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
