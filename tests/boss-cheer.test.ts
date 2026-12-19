import assert from 'node:assert/strict';
import test from 'node:test';
import { Graphics } from 'pixi.js';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { WORLDS } from '../lib/game/content';
import {
  loss,
  phone,
  short,
  seats,
  checkMargins,
  rig,
  sprites,
} from './support/boss-shots';
import { bossShow } from '../lib/game/effects/motion/boss-motion';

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
  assert.equal(endings.size, WORLDS.length);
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

void test('a boss hit leaves a wound and the quota leaves a corpse, even after rewinding the broadcast', (t) => {
  const cam = rig(t, true);
  const { wreck, cue, body } = loss('moon');
  const face = (count: number, at: number, gentle = false, v = 10) => {
    wreck.bossHits = count;
    wreck.bossHit = { at: cue.at, id: body.id, hits: count };
    wreck.time = cue.at + at;
    cam.draw(phone, wreck, false, 'moon', gentle, v);
    return sprites(cam.view)[0]?.texture.label;
  };
  assert.equal(face(1, 0.2), 'grudge-moon-1');
  assert.equal(face(2, 0.24), 'grudge-moon-1');
  assert.equal(face(3, 0.24), 'grudge-moon-2');
  assert.equal(face(3, 0.24, true), 'grudge-moon-0');
  assert.equal(face(3, 0.24, false, 9), body.part);
  assert.equal(face(1, 0.2), 'grudge-moon-1');
});

void test('every booked boss keeps local hits on the crown and remote hits on TV', (t) => {
  const cam = rig(t, 'knockout');
  for (const { id, act } of WORLDS) {
    const { wreck, body, cue } = loss(id, false);
    wreck.bossHits = act;
    wreck.bossHit = act ? { id: body.id, hits: act, at: cue.at } : undefined;
    wreck.time = cue.at + 0.13;
    for (const stage of [phone, short]) {
      cam.draw(stage, wreck, false, id, false, 10);
      assert.equal(cam.sendoff.visible, true, id);
      assert.equal(cam.stamp.visible || cam.view.visible, false);
      const box = cam.sendoff.getBounds();
      assert.ok(box.minY >= stage.top && box.maxY <= stage.bottom);
      const gems = cam.sendoff.getChildByLabel('crown-jewels');
      assert.equal(gems?.visible, act > 0);
    }
    if (!act) continue;
    cam.draw({ ...phone, cutaway: 0.52 }, wreck, false, id, false, 10);
    assert.equal(
      cam.sendoff.visible || cam.view.visible || cam.stamp.visible,
      false,
    );
    body.x += 550;
    cam.draw(phone, wreck, false, id, false, 10);
    assert.equal(cam.sendoff.visible, false);
    assert.equal(cam.view.visible, true, id);
    assert.equal(cam.stamp.visible, true, id);
  }
});

void test('the actual rival wears a crown, then leaves the arena as a flatulent angel exactly once', (t) => {
  const cam = rig(t, 'knockout');
  const { wreck, body, cue } = loss('moon', false);
  const shot = { ...phone, top: 50 };
  const draw = (hits: number, age: number, gentle = false, reduced = false) => {
    wreck.bossHits = hits;
    wreck.bossHit = hits ? { at: cue.at, id: body.id, hits } : undefined;
    wreck.time = cue.at + age;
    cam.draw(shot, wreck, reduced, 'moon', gentle, 10);
    return sprites(cam.sendoff)
      .filter((s) => s.visible)
      .map((s) => [s.texture.label, s.x, s.y, s.rotation, s.width, s.height]);
  };
  const before = draw(0, -0.4);
  assert.deepEqual(
    before.map(([name]) => name),
    ['bossCrown'],
  );
  const struck = draw(2, 0.25);
  assert.equal(cam.stamp.visible || cam.view.visible, false);
  assert.equal(cam.sendoff.visible, true);
  assert.equal(struck[0]?.[0], 'bossCrown');
  const gems = cam.sendoff.getChildByLabel('crown-jewels');
  assert.ok(gems instanceof Graphics && gems.visible);
  const dots = gems.context.instructions.slice();
  const high = cam.sendoff.y;
  draw(2, 1.1);
  assert.ok(cam.sendoff.y > high + 9, 'crown pops off on contact');
  assert.ok(dots.length > 0);
  assert.ok(dots.every((line, i) => gems.context.instructions[i] === line));
  draw(1, 0.11);
  assert.notEqual(gems.context.instructions[0], dots[0]);
  assert.deepEqual(draw(2, 0.25), struck, 'contact did not rewind');
  draw(2, 0.12, false, true);
  const stationary = cam.sendoff.getBounds().y;
  draw(2, 0.81, false, true);
  assert.equal(cam.sendoff.getBounds().y, stationary);
  const first = draw(3, 0.89);
  assert.equal(gems.visible, false);
  assert.equal(cam.view.visible || cam.stamp.visible, false);
  for (const key of ['bossKO', 'grudge-moon-2', 'bossHalo'])
    assert.ok(
      first.some(([name]) => name === key),
      key,
    );
  assert.equal(
    first.filter(([name]) => name === 'bossDown' || name === 'bossWing').length,
    2,
  );
  wreck.bodies = [];
  const jet = draw(3, 1.76);
  assert.ok(jet.some(([name]) => name === 'bossJet'));
  assert.deepEqual(draw(3, 0.89), first, 'seeking back lost the body');
  const still = draw(3, 0.38, true, true);
  assert.ok(still.some(([key]) => key === 'grudge-moon-0'));
  assert.deepEqual(draw(3, 1.41, true, true), still);
  draw(3, 3.6);
  assert.equal(
    cam.sendoff.visible || cam.stamp.visible || cam.view.visible,
    false,
  );
  wreck.bodies = [body];
  assert.deepEqual(draw(0, -0.4), before);
  cam.reset();
  assert.equal(cam.sendoff.visible, false);
});
