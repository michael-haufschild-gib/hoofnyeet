import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { KITS } from '../lib/game/catalogue/kits';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { WORLDS, worldById, type WorldId } from '../lib/game/content';
import { bossPart } from '../lib/game/crash/rig';
import { BossCam } from '../lib/game/crew/boss-cam';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import { bossShow } from '../lib/game/effects/motion/boss-motion';
import sheet from '../public/art/sprites.json';

const phone = {
  w: 360,
  h: 640,
  top: 198,
  bottom: 586,
  x: 160,
  y: 469,
  zoom: 0.68,
  buttons: { top: 111, bottom: 191, inset: 95 },
};
const short = {
  w: 568,
  h: 320,
  top: 82,
  bottom: 279,
  x: 241,
  y: 214,
  zoom: 0.63,
  buttons: { top: 126, bottom: 199, inset: 85 },
};

function loss(world: WorldId, distant = true) {
  const body = {
    id: 7,
    part: bossPart(world),
    boss: true,
    w: 184,
    h: 168,
    angle: 0.07,
    tint: 0xffffff,
    alpha: 1,
    x: distant ? 2900 : 1068,
    y: -103,
  };
  const cue: CarnageCue = {
    id: 'quota',
    kind: 'boss',
    at: 1.5,
    x: body.x,
    y: body.y,
    world,
    bodyId: 7,
    seed: 32,
    power: 2,
    cutaway: true,
  };
  const hits = 3 + 2 * worldById(world).act;
  const wreck: CrashFrame = {
    bodies: [body],
    bossHits: hits,
    bossHit: { id: 7, at: 1.5, hits },
    havoc: 0,
    focusX: 1000,
    focusY: -52,
    synergy: '',
    kicks: 1,
    time: 2.05,
    abilityReady: false,
    abilityAge: 5,
    caption: '',
    flash: 0,
    carnage: { cues: [cue], attachments: [] },
  };
  return { body, cue, wreck, hits };
}

function rig(t: TestContext) {
  const keys = new Set([
    ...Object.keys(sheet),
    ...Object.values(KITS).flatMap((k) => Object.values(k)),
    'brain',
    'ghost-head',
    'copier',
    'swimring',
    'offended-head',
    'officeGoose',
  ]);
  const bank = Object.fromEntries(
    [...keys].map((k) => [
      k,
      new Texture({ source: Texture.WHITE.source, label: k }),
    ]),
  );
  const cam = new BossCam(bank);
  t.after(() => {
    cam.view.destroy({ children: true });
    cam.stamp.destroy({ context: true });
    for (const tex of Object.values(bank)) tex.destroy(false);
  });
  return cam;
}

function sprites(layer: Container): Sprite[] {
  return layer.children.flatMap((child) =>
    child instanceof Sprite ? [child] : sprites(child),
  );
}

void test('a fresh defeat reaches the winning pose in half a second but old recordings keep all six seconds', () => {
  for (const { id } of WORLDS) {
    const { body, cue } = loss(id);
    const visit = (time: number) => bossShow(cue, cue.at + time, body);
    assert.equal(visit(-0.02), null);
    assert.equal(visit(0)?.reverse, 0);
    assert.ok((visit(0.28)?.reverse ?? 0) > 0.9, id + ' reversal too late');
    assert.ok((visit(0.55)?.punch ?? 0) > 0.99, id + ' missing quick finale');
    assert.equal(visit(0.65)?.alpha, 1);
    assert.equal(visit(1.2), null);
    delete cue.cutaway;
    assert.equal(visit(0.55)?.punch, 0);
    assert.ok(visit(5.4));
    assert.equal(visit(6), null);
  }
});

void test('a hit stamps the actual target and each additional contact advances its pips without replaying a win', (t) => {
  const cam = rig(t);
  const { wreck, body, cue } = loss('reef', false);
  wreck.carnage = { cues: [], attachments: [] };
  wreck.time = 1.59;
  function hit(hits: number) {
    wreck.bossHits = hits;
    wreck.bossHit = { at: 1.5, id: body.id, hits };
    cam.draw(phone, wreck, false, 'reef');
    assert.equal(cam.view.visible, false);
    assert.equal(cam.stamp.visible, true);
    return cam.stamp.context.instructions.slice();
  }
  const before = hit(1);
  const after = hit(2);
  assert.notEqual(before[0], after[0]);
  const x = cam.stamp.x;
  body.x += 56;
  cam.draw(phone, wreck, false, 'reef');
  assert.ok(cam.stamp.x > x + 25, 'Hit did not follow boss');
  assert.equal(
    cam.stamp.context.instructions[0],
    after[0],
    'Re-inked a held score',
  );
  wreck.carnage.cues.push(cue);
  hit(3);
  assert.equal(cam.stamp.label, 'boss-check');
  wreck.bossHit = { at: 3.1, id: body.id, hits: 7 };
  wreck.bossHits = 7;
  wreck.time = 3.12;
  cam.draw(phone, wreck, false, 'reef');
  assert.equal(
    cam.stamp.visible,
    false,
    'Extra collision restarted a completed badge',
  );
});

void test('each distant finish shows the right cast in the same nine slots and clears both thumb zones', (t) => {
  const cam = rig(t);
  const row = sprites(cam.view);
  assert.equal(row.length, 9);
  const endings = new Set<string>();
  for (const { id } of WORLDS) {
    const { wreck, body } = loss(id);
    const receipt = structuredClone(wreck);
    for (const shot of [phone, short]) {
      for (const x of [shot.x, shot.w - shot.x]) {
        cam.draw({ ...shot, x }, wreck, false, id);
        assert.equal(cam.view.visible, true, id + ' finale missing');
        assert.equal(cam.stamp.visible, true, id + ' check missing');
        assert.equal(cam.stamp.label, 'boss-check');
        const box = cam.view.children[0]?.getBounds();
        if (!box) assert.fail('Boss broadcast lost its case');
        const below = box.minY > shot.buttons.bottom;
        const inside =
          box.minX > shot.buttons.inset &&
          box.maxX < shot.w - shot.buttons.inset;
        assert.equal(below || inside, true, id + ' covering a button');
        assert.ok(box.minY >= shot.top && box.maxY < shot.bottom);
      }
    }
    const cast = row.filter((s) => s.visible);
    assert.ok(
      cast.some((s) => s.texture.label === body.part),
      id + ' wrong boss',
    );
    const guest = cast.find((s) => s.texture.label !== body.part);
    assert.ok(
      guest && guest.width > 42 && guest.texture.label,
      id + ' missing ending',
    );
    endings.add(guest.texture.label);
    assert.deepEqual(wreck, receipt);
    assert.ok(sprites(cam.view).every((s, i) => s === row[i]));
  }
  assert.equal(endings.size, 12);
});

void test('seeking across a distant win never borrows the next hit or invents one on old footage', (t) => {
  const cam = rig(t);
  const { wreck, cue } = loss('clock');
  const held = (at: number) => {
    cam.draw(phone, { ...wreck, time: at }, true, 'clock', true);
    return sprites(cam.view)
      .filter((n) => n.visible)
      .map((n) => [
        n.texture.label,
        n.x,
        n.y,
        n.width,
        n.height,
        n.rotation,
        n.alpha,
      ]);
  };
  const snapshot = held(2.02);
  assert.equal(cam.view.visible, true);
  assert.deepEqual(held(1.72), snapshot);
  held(1.46);
  assert.equal(cam.view.visible || cam.stamp.visible, false);
  assert.deepEqual(held(2.02), snapshot);
  delete cue.cutaway;
  delete wreck.bossHit;
  held(2.02);
  assert.equal(cam.view.visible || cam.stamp.visible, false);
});

void test('a new boss stamps the check on one, two or three contacts while older tours keep their own quota', (t) => {
  const cam = rig(t);
  for (const { id, act } of WORLDS) {
    for (const contentVersion of [7, 8]) {
      const { wreck, body } = loss(id);
      const goal = contentVersion === 8 ? act + 1 : act * 2 + 3;
      const pose = (hits: number) => {
        wreck.bossHits = hits;
        wreck.bossHit = { at: 1.5, id: body.id, hits };
        cam.draw(phone, wreck, false, id, false, contentVersion);
        return cam.stamp.label;
      };
      wreck.time = 1.65;
      if (goal > 1) assert.equal(pose(goal - 1), 'boss-hit');
      assert.equal(pose(goal), 'boss-check', id + ' v' + contentVersion);
      assert.equal(cam.stamp.visible, true);
    }
  }
});

const seats = [
  { ...phone, top: 102, wager: { left: 7, right: 353, top: 105, bottom: 178 } },
  { ...short, wager: { left: 6, right: 562, top: 120, bottom: 204 } },
  {
    ...short,
    h: 255,
    top: 80,
    bottom: 226,
    wager: { left: 12, right: 556, top: 113, bottom: 196 },
  },
  {
    ...phone,
    w: 1220,
    h: 744,
    x: 510,
    y: 313,
    top: 85,
    bottom: 685,
    wager: { left: 138, right: 773, top: 187, bottom: 409 },
  },
  {
    ...phone,
    w: 960,
    h: 420,
    x: 498,
    y: 215,
    top: 74,
    bottom: 352,
    wager: { left: 405, right: 912, top: 127, bottom: 304 },
  },
];

function checkMargins(node: Container | undefined, shot: ArcadeShot) {
  if (!node || !shot.wager) assert.fail('Missing witness or gauge');
  const { left, right, top, bottom } = shot.wager;
  const b = node.getBounds();
  if (shot.h === 255 && b.maxY < top) assert.ok(b.maxX < right - 43);
  assert.ok(
    b.minX >= 0 &&
      b.maxX <= shot.w &&
      b.minY >= shot.top &&
      b.maxY <= shot.bottom,
    node.label + ' fell outside stage on ' + shot.w,
  );
  assert.ok(
    b.minX > right || b.maxX < left || b.minY > bottom || b.maxY < top,
    node.label + ' obscures timing on ' + shot.w,
  );
}

void test('direct hit seals and remote cutaways leave the measured bounce gauge free through the entire pulse', (t) => {
  const cam = rig(t);
  for (const seat of seats) {
    const shot = { ...seat, buttons: undefined };
    for (const far of [false, true]) {
      const { wreck, body } = loss('clock', far);
      const { left, right, top, bottom } = shot.wager;
      if (!far) {
        // Cover the actual actor with the timing marker.
        body.x = wreck.focusX + ((left + right) / 2 - shot.x) / shot.zoom;
        body.y = wreck.focusY + ((top + bottom) / 2 - shot.y) / shot.zoom;
      }
      for (const time of [1.5, 1.607, 2.05]) {
        wreck.time = time;
        cam.draw(shot, wreck, false, 'clock', false, 8);
        assert.equal(cam.stamp.visible, true);
        checkMargins(cam.stamp, shot);
        if (cam.view.visible) checkMargins(cam.view.children[0], shot);
        assert.equal(
          cam.view.visible,
          true,
          (far ? 'Remote' : 'Covered') + ' cameo on ' + shot.w,
        );
      }
    }
  }
});

void test('the passenger who delivers the winning hit takes the bow in a live cutaway', (t) => {
  const cam = rig(t);
  const { wreck, body, cue } = loss('opera');
  wreck.show = {
    ...crashLineup(boardingOrder('opera', 31)),
    bank: { state: 'live', turn: 1, pot: 1250 },
    lastCall: {
      at: cue.at,
      bodyId: 9,
      bossId: body.id,
      friend: 'vibrato',
      stampede: false,
    },
  };
  function witness() {
    cam.draw(phone, wreck, false, 'opera', false, 8);
    const actor = sprites(cam.view).find(
      (s) => s.visible && s.texture.label !== body.part,
    );
    return actor?.texture.label;
  }
  assert.equal(witness(), 'vibrato');
  if (!wreck.show.lastCall) assert.fail('Missing cast');
  wreck.show.lastCall.at -= 0.1;
  assert.equal(witness(), 'chandelier', 'Do not misattribute another incident');
});
