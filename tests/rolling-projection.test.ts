import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import { frameGame } from '../lib/game/camera';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { quiet } from '../lib/game/catalogue/encores/antics';
import type { TumblePose } from '../lib/game/crash/injury/coat';
import { createGame } from '../lib/game/game-state';
import { fitBody } from '../lib/game/renderer/anatomy/placement';
import { magnify } from '../lib/game/renderer/magnifier';
import { dressJaw } from '../lib/game/renderer/wreck/road-face';
import { body, pile } from './support/marker';

function rolling() {
  const w = pile();
  const coat: TumblePose = {
    x: 100,
    y: -360,
    angle: -1.33,
    spin: 8,
    hinges: [],
    bones: { ribs: 0, limbs: [] },
    tear: { kind: 1, leg: 1, level: 1, opened: 0.2, at: 0.2, bites: 0 },
  };
  w.tumble = coat;
  w.show = crashLineup(boardingOrder('farm', 31), undefined, 31);
  w.show.rolling = true;
  return { w, coat };
}

void test('a jaw crossing the ribs moves the shoulder through zero without flipping the coat', () => {
  const { w, coat } = rolling();
  const face = new Container();
  // The near pass on a narrow Farm bounce. The shoulder and jaw can
  // actually coincide for a tick before the articulated head swings free.
  const r = {
    zoom: 0.68,
    w: 390,
    h: 751,
    world: { x: 127, y: 585 },
    hudInset: 80,
    captionInset: 37,
    framing: null,
    reduced: false,
  };
  const at = (gap: number) => {
    face.position.set(coat.x + gap / r.zoom, coat.y);
    return fitBody(r, w, coat, face);
  };
  const centre = at(0);
  assert.ok(Math.hypot(centre.x - coat.x, centre.y - coat.y) * r.zoom > 20);
  let previous = at(-20);
  for (let gap = -18; gap <= 20; gap += 2) {
    const now = at(gap);
    const travel = Math.hypot(now.x - previous.x, now.y - previous.y);
    assert.ok(travel * r.zoom < 2.5, 'coat jumped at gap ' + gap);
    previous = now;
  }
  coat.tear.severed = w.time;
  assert.deepEqual(at(0), centre);
  w.time += 0.25;
  assert.equal(at(0).x, coat.x);
  assert.equal(at(0).y, coat.y);
  w.time -= 0.25;
  assert.deepEqual(at(0), centre);
  face.destroy();
});

void test('the first live caption and a late layout pass share one rolling horizon', () => {
  const s = createGame();
  const { w } = rolling();
  s.wreck = w;
  s.phase = 'landing';
  s.launched = true;
  s.contentVersion = 11;
  for (const [width, height, caption] of [
    [320, 489, 37],
    [390, 751, 37],
    [915, 294, 24],
    [1280, 670, 40],
  ] as const) {
    const frame = (bar: number) =>
      frameGame(s, width, height, null, 0, false, bar, 80);
    for (const time of [0.07, 0.35, 1.3]) {
      s.phaseTime = w.time = time;
      const empty = frame(0),
        measured = frame(caption);
      assert.equal(empty.ground, measured.ground);
      assert.equal(empty.zoom, measured.zoom);
      assert.ok(frame(58).ground <= measured.ground);
    }
  }
});

void test('a late landscape caption does not shrink the rising face or coat', () => {
  const { w, coat } = rolling();
  if (!w.show) assert.fail('Missing cast');
  w.show.antics = quiet;
  w.carnage = { cues: [], attachments: [], spill: { at: 0.2, pieces: [] } };
  w.time = 0.55;
  const r = {
    zoom: 0.42,
    w: 915,
    h: 344,
    hudInset: 80,
    world: { x: 415, y: 255 },
    framing: null,
    reduced: true,
    outfit: { hat: 'helmet' as const },
  };
  const head = new Sprite(Texture.WHITE);
  const sample = (captionInset: number) => {
    const shot = { ...r, captionInset };
    head.scale.set(72, 76);
    dressJaw(shot, w, head);
    return [head.width * r.zoom, fitBody(shot, w, coat, head).scale] as const;
  };
  const initial = sample(0);
  assert.deepEqual(sample(24), initial);
  assert.ok(Math.abs(sample(23.3)[0] - initial[0]) < 0.2);
  assert.ok(sample(46)[1] < initial[1], 'measured extra line ignored');
  w.show.rolling = undefined;
  assert.ok(sample(0)[0] > sample(24)[0], 'legacy optics were changed');
  head.destroy();
});

void test('the rising ghost is readable on arrival while its lens eases nearby actors apart on seek', () => {
  const { w } = rolling();
  w.aftermath = { id: 'dignified', anchorX: 0, active: true };
  w.focusId = 7;
  w.focusY = -475;
  const ghost = { ...body(7, 'ghost-head', 100, -475), w: 90, h: 115 };
  const jaw = body(12, 'offended-head', 40, -520);
  w.bodies = [ghost, jaw];
  const stage = {
    w: 390,
    zoom: 0.6,
    framing: {
      x: 100,
      y: 0,
      zoom: 0.6,
      ground: 585,
      subjectTop: 220,
      safeTop: 80,
    },
    world: { x: 135, y: 585 },
    outfit: { hat: 'helmet' },
  };
  const sample = (time: number) => {
    const posed = magnify(stage, { ...w, time });
    if (!posed) assert.fail('Missing ghost');
    const [driver, face] = posed.wreck.bodies;
    if (!driver || !face) assert.fail('Incomplete cast');
    assert.equal(driver.x, ghost.x);
    assert.equal(driver.y, ghost.y);
    assert.ok(driver.h > ghost.h);
    return (jaw.x - face.x) * stage.zoom;
  };
  let last = sample(6.4);
  assert.equal(last, 0);
  for (let tick = 1; tick <= 10; tick++) {
    const step = sample(6.4 + tick / 40);
    assert.ok(step >= last && step - last < 3);
    last = step;
  }
  assert.ok(last > 8);
  assert.equal(sample(6.4), 0);
  assert.equal(sample(7), last);
});
