import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Sprite, Text, Texture } from 'pixi.js';
import { crashLineup, type Pinball } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { stage as markerStage } from './support/marker';
import {
  pinballCue,
  railTime,
  RAIL,
} from '../lib/game/catalogue/encores/pinball';
import {
  tablePose,
  ballPose,
  smile,
} from '../lib/game/effects/pinball/blocking';
import { PinballStage } from '../lib/game/effects/pinball/stage';

function viewport(w: number, h: number, top: number, bottom: number) {
  return {
    w,
    h,
    top,
    bottom,
    x: w * 0.734,
    y: (top + bottom) * 0.5,
    zoom: 0.54,
  };
}
const phone = viewport(320, 568, 100, 412);
const clean: Pinball = { shots: [] };
function pose(time: number, table = clean, reduced = false) {
  const p = tablePose(phone, table, time, reduced);
  if (!p) assert.fail('Missing pin table');
  return p;
}

void test('the table fits the left lane, the HUD and a distant boss replay without swallowing the pony', () => {
  for (const screen of [
    phone,
    viewport(568, 216, 74, 161),
    viewport(667, 318, 85, 254),
    viewport(1440, 900, 116, 768),
  ]) {
    const width = Math.min(
      214,
      screen.w * 0.35,
      (screen.bottom - screen.top) * 0.82,
    );
    const camera =
      width < 86
        ? undefined
        : { right: width + 14, bottom: screen.top + width * 0.83 + 8 };
    for (const inset of [undefined, camera]) {
      const p = tablePose(screen, clean, 10.3, false, inset);
      if (!p) assert.fail('Missing cabinet');
      const { x, y, sx, sy } = p.layout;
      assert.equal(x - 143 * sx >= 0, true);
      assert.equal(x + 143 * sx <= screen.x - 37, true);
      assert.equal(y - 71 * sy >= screen.top, true);
      assert.equal(y + 248 * sy <= screen.bottom, true);
      if (inset)
        assert.equal(
          x - 143 * sx > inset.right || y - 71 * sy > inset.bottom,
          true,
        );
      assert.equal(Math.min(sx, sy) * 60 > 14, true);
    }
  }
});

void test('aim, contact, swallowed ball and missed splash are independent of draw rate and reverse scrubs', () => {
  const at = 8.942;
  const shot = pinballCue(clean, at)?.shot;
  if (!shot) assert.fail('Missing double bank');
  const live = ballPose(pose(at));
  const book = { shots: [shot] };
  const sent = ballPose(pose(at, book));
  assert.equal(live?.x, sent?.x);
  assert.equal(live?.y, sent?.y);
  assert.equal(live?.angle, sent?.angle);
  for (const i of [0, 1]) {
    const contact = ballPose(pose(railTime(shot, i), book));
    if (!contact) assert.fail('Ball disappeared between cushions');
    assert.equal(Math.abs(contact.x - (i ? -RAIL : RAIL)) < 1e-6, true);
  }
  const paid = { shots: [{ ...shot, potted: at + 0.46 }] };
  assert.equal(ballPose(pose(9.5, paid)), undefined);
  assert.equal(ballPose(pose(9.31))?.splat, true);
  assert.equal(ballPose(pose(9.31, clean, true))?.angle, 0);
  assert.deepEqual(ballPose(pose(at)), live);
  assert.equal(tablePose(phone, clean, 7.1, false), undefined);
  assert.equal(tablePose(phone, undefined, 8.6, false), undefined);
  assert.equal(tablePose(phone, paid, 15, false), undefined);
});

function sprites(root: Container): Sprite[] {
  if (!root.visible) return [];
  if (root instanceof Sprite) return [root];
  return root.children.flatMap(sprites);
}

void test('on a shallow pitch the flying grin stays clear of the scoreboard, then lands at the extra kick', () => {
  const screen = { ...viewport(568, 215, 80, 159), y: 95 };
  const pot = 12.91;
  const table = {
    shots: [
      { banks: 2, turn: 2, chain: 3, at: 12.45, points: 450, potted: pot },
    ],
    puntAt: pot + 0.225,
  };
  let arrival = 0;
  for (let i = 0; i <= 27; i++) {
    const p = tablePose(screen, table, pot + i / 120, false);
    if (!p) assert.fail('Missing punt');
    const m = smile(p);
    const radius = m.size * p.layout.sy * 57;
    const y = p.layout.y + m.y * p.layout.sy;
    assert.equal(y - radius >= screen.top, true);
    assert.equal(y + radius <= screen.bottom, true);
    arrival = p.layout.x + m.x * p.layout.sx;
  }
  assert.equal(Math.abs(arrival - screen.x) < 14, true);
});

function prompt(text: Text, width: number, height: number) {
  Object.defineProperties(text, {
    width: { get: () => width * text.scale.x },
    height: { get: () => height * text.scale.y },
  });
}

void test('a simultaneous bounce must leave the moving ball and its pocket score clear on a 215 pixel landscape display', () => {
  const { r, s, w, paint } = markerStage();
  try {
    r.w = 568;
    r.h = 215;
    r.hudInset = 80;
    r.captionInset = 48;
    r.zoom = 0.33;
    r.gentle = true;
    r.world.position.set(420 - w.focusX * r.zoom, 119 - w.focusY * r.zoom);
    const show = crashLineup(boardingOrder('farm', 5), {
      opening: 'bubbles',
      apex: 'vortex',
      finale: 'billiards',
    });
    w.kicks = 0;
    w.abilityReady = false;
    w.show = show;
    const { timing, view } = r.cast.encore;
    const award = view.children.find(
      (child) => child instanceof Text && child !== timing,
    );
    if (!(award instanceof Text)) assert.fail('Missing applause');
    prompt(award, 204, 44);
    prompt(timing, 113, 34);
    w.time = 9.23;
    paint();
    r.cast.draw(r, s);
    const app = r.cast.overlay.getChildByLabel('table', true);
    if (!app) assert.fail('Missing pinball machine');
    assert.equal(timing.visible, true);
    assert.equal(timing.width > 70, true);
    assert.equal(
      timing.x - timing.width * 0.5 > app.x + 143 * app.scale.x,
      true,
    );
    show.lastTap = { at: 9.4, x: 0, y: 0, index: 4, grade: 'perfect' };
    w.time = 9.51;
    paint();
    r.cast.draw(r, s);
    assert.equal(r.playerLabel.text, 'ACE! +100');
    assert.equal(award.visible, false);
  } finally {
    r.app.stage.destroy({ children: true });
  }
});

void test('a leaving Boss Cam cannot move a live double to a different spot under the thumb', () => {
  const { r, s, w } = markerStage();
  try {
    s.boss = true;
    r.w = 320;
    r.h = 568;
    r.hudInset = 100;
    r.captionInset = 140;
    r.gentle = true;
    r.world.position.set(140, 300);
    w.show = crashLineup(boardingOrder('farm', 20), {
      opening: 'inspector',
      apex: 'shoal',
      finale: 'billiards',
    });
    w.show.lastCall = {
      at: 8.95,
      bodyId: 7,
      bossId: 91,
      friend: 'eggatha',
      stampede: false,
    };
    const boss = w.bodies.find((b) => b.id === 91);
    if (!boss) assert.fail('Missing boss');
    boss.x = -1000;
    boss.boss = true;
    function spot(t: number) {
      w.time = t;
      r.cast.draw(r, s);
      const stage = r.cast.overlay.getChildByLabel('table', true);
      if (!stage) assert.fail('The pin table was never drawn');
      return [stage.x, stage.y, stage.scale.x];
    }
    const shelf = spot(10.34);
    assert.equal(r.cast.boss.view.visible, true);
    assert.deepEqual(spot(10.5), shelf);
    assert.deepEqual(spot(10.66), shelf);
    assert.equal(r.cast.boss.view.visible, false);
  } finally {
    r.app.stage.destroy({ children: true });
  }
});

void test('lazy normal and gentle kits never show each other’s props after jumps, resets or a late load', () => {
  const art: Record<string, Texture> = {};
  const stage = new PinballStage(art);
  try {
    stage.draw(phone, clean, 8.61, false, false);
    assert.equal(stage.view.children.length, 0);
    for (const key of ['gob', 'chomp', 'tongue', 'peeper', 'molar', 'ticker'])
      art[key] = Texture.WHITE;
    stage.draw(phone, clean, 8.61, false, false);
    const count = sprites(stage.view).length;
    assert.equal(count >= 3, true);
    const face = sprites(stage.view).find((s) => s.width < 100);
    assert.equal(face?.width, 67, 'A rolling molar keeps the scaled cell size');
    stage.draw(viewport(568, 215, 80, 159), clean, 8.75, false, false);
    assert.equal(
      (face?.getBounds().height ?? 0) >= 19,
      true,
      'Keep the playing piece legible on short landscape handsets',
    );
    stage.draw(phone, clean, 8.61, false, true);
    assert.equal(stage.view.visible, true);
    assert.equal(sprites(stage.view).length, 0);
    stage.draw(phone, clean, 13.15, false, false);
    assert.equal(sprites(stage.view).length >= 5, true);
    const bounded = stage.view.children.length;
    for (let frame = 0; frame < 120; frame++)
      stage.draw(
        phone,
        clean,
        7.45 + frame * 0.054,
        frame % 3 === 0,
        frame % 4 === 0,
      );
    stage.draw(phone, clean, 8.61, false, false);
    assert.equal(sprites(stage.view).length, count);
    assert.equal(stage.view.children.length, bounded);
    const machines = [...stage.view.children];
    stage.draw(phone, undefined, 8.61, false, false);
    assert.equal(stage.view.visible, false);
    assert.equal(stage.view.children.length, 0);
    stage.draw(phone, clean, 12.3, true, true);
    machines.forEach((m, i) =>
      assert.equal(stage.view.children[i]?.uid, m.uid),
    );
    stage.reset();
    assert.equal(stage.view.visible, false);
  } finally {
    stage.view.destroy({ children: true });
  }
});
