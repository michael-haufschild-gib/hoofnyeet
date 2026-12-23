import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boardingOrder,
  GATE,
  untilGate,
  passGate,
} from '../lib/game/catalogue/crew';
import { PHYSICS } from '../lib/game/simulation';
import {
  flightTarget,
  wingPose,
  marquee,
  bootPose,
} from '../lib/game/crew/staging';

const stages = [
  { w: 320, h: 345, top: 88, bottom: 340, x: 148, y: 199, zoom: 0.48 },
  { w: 650, h: 197, top: 81, bottom: 174, x: 266, y: 89, zoom: 0.26 },
  { w: 390, h: 755, top: 170, bottom: 705, x: 205, y: 650, zoom: 0.65 },
  { w: 1280, h: 630, top: 115, bottom: 575, x: 571, y: 195, zoom: 1.12 },
  { w: 720, h: 1190, top: 0, bottom: 1190, x: 391, y: 457, zoom: 1.15 },
];

function allAboard() {
  let crew = boardingOrder('office', 0);
  for (let i = 0; i < 6; i++) crew = passGate(crew, untilGate(i, 0), true, 0.5);
  return crew;
}

void test('the rolling target reaches the player at crossing and clears the frame edges for the whole cue', () => {
  for (const shot of stages) {
    for (const reduced of [true, false]) {
      const cue = flightTarget(
        shot,
        GATE.first,
        GATE.first,
        PHYSICS.flipTime,
        reduced,
      );
      assert.equal(cue.visible, false);
      const at = flightTarget(shot, GATE.first, 0, PHYSICS.flipTime, reduced);
      assert.equal(at.open, true);
      assert.equal(at.x, shot.x);
      assert.equal(at.y, shot.y);
      for (let remain = 0.65; remain > 0; remain -= 0.01) {
        const t = flightTarget(
          shot,
          GATE.first - remain,
          remain,
          PHYSICS.flipTime,
          reduced,
        );
        assert.equal(t.visible, true);
        assert.equal(t.open, true);
        assert.ok(t.x >= shot.x - 0.001 && t.x + t.size * 0.5 <= shot.w);
        assert.ok(t.y >= 0 && t.y <= shot.h);
        const banner = marquee(shot, t.x, t.y, 130, 22, t.size / 2);
        assert.ok(banner.x >= 65 && banner.x <= shot.w - 65);
        assert.ok(banner.y - 11 >= shot.top && banner.y + 11 <= shot.bottom);
      }
    }
  }
});

void test('six riders stay behind the pony on the narrowest displays, with a still pose under reduced motion', () => {
  for (const shot of stages) {
    const crew = allAboard();
    for (const [index, receipt] of crew.team.entries()) {
      const p = wingPose(shot, index, receipt.at, 13, false);
      assert.ok(p.x < shot.x && p.x >= 8, p.x + ' left');
      assert.ok(p.y >= shot.top && p.y <= shot.bottom, p.y + ' top');
      assert.ok(p.size >= 20);
      assert.deepEqual(
        wingPose(shot, index, receipt.at, 12, true),
        wingPose(shot, index, receipt.at, 14, true),
      );
    }
  }
});

void test('the finishing shoe falls from above, strikes on contact, peels away and plants the toe through the last pose', () => {
  for (const shot of stages) {
    const pose = (seconds: number, since?: number, energy = 1) =>
      bootPose(shot, seconds, 0.3, since, energy, false);
    const start = pose(0);
    const half = pose(0.15);
    const dive = pose(0.32);
    const hit = pose(0.42, 0);
    const release = pose(0.48, 0.06);
    const planted = pose(1.47, 1.05);
    const bounce = pose(0.78, 0.36);
    assert.ok(
      start.offset < half.offset &&
        half.offset < dive.offset &&
        dive.offset < 0,
    );
    assert.ok(start.offset < -shot.y);
    assert.equal(hit.offset, 0);
    assert.equal(release.offset, 0);
    assert.ok(hit.width > release.width && hit.height < release.height);
    assert.ok(hit.width > planted.width * 1.15);
    assert.ok(hit.height < planted.height * 0.72);
    assert.ok(hit.width <= shot.w * 0.8);
    assert.ok(dive.height > hit.height * 1.62);
    assert.ok(bounce.offset < 0);
    assert.ok(pose(0.78, 0.36, 0.2).width < bounce.width);
    assert.equal(pose(1.18, 0.76).opacity, 1);
    const stamp = pose(1.3, 0.89);
    assert.equal(stamp.offset, 0);
    assert.ok(stamp.width > planted.width && stamp.height < planted.height);
    assert.equal(planted.offset, 0);
    assert.equal(planted.width, planted.height);
    assert.deepEqual(
      bootPose(shot, 0.28, 0.3, undefined, 1, true),
      bootPose(shot, 0.55, 0.3, 0.11, 1, true),
    );
  }
});
