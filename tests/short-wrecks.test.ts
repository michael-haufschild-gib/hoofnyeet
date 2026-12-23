import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite } from 'pixi.js';
import { initPhysics, CrashWorld } from '../lib/game/crash';
import {
  act,
  createGame,
  startGame,
  STEP,
  stepGame,
} from '../lib/game/simulation';
import { casting } from '../lib/game/acts/casting';
import { modifiers } from '../lib/game/content';
import {
  supportedStomp,
  controlledBody,
  type CrashFrame,
} from '../lib/game/catalogue/wreck';
import { wipeouts } from '../lib/game/crash/injury/catalogue';
import { paintBodies, paintMarker } from '../lib/game/renderer/wreck-layer';
import { theatre } from './renderer-theatre';

function miss(mode: 'early' | 'post') {
  const s = createGame();
  startGame(s);
  const seed = 81236;
  s.bill = { ...casting(seed, 0, 11), wipeout: 'squeeze' };
  Object.assign(s, {
    seed,
    world: 'farm',
    contentVersion: 11,
    reactive: true,
    equipment: ['spring'],
    ability: 'spring',
    mod: modifiers(['spring'], 'farm'),
  });
  for (let i = 0; i < 1500 && s.phase !== 'landing'; i++) {
    if (s.phase === 'runup') act(s, mode === 'early' ? 'special' : 'primary');
    stepGame(s);
  }
  assert.equal(s.jumpMiss, mode);
  const crash = new CrashWorld(s);
  let breakup: CrashFrame | undefined;
  try {
    for (let k = 0; k < 180; ++k) {
      crash.step(STEP);
      const w = crash.snapshot();
      assert.equal(w.havoc, 0);
      assert.equal(w.carnage?.wound, undefined);
      if (supportedStomp(w)) {
        if (!breakup) assert.fail('No breakup before the shoe');
        assert.equal(w.show?.stomp?.strike?.points, 0);
        return { s, breakup, hit: w };
      }
      if (w.carnage?.spill) breakup = w;
    }
    return assert.fail('No shoe on a missed launch');
  } finally {
    crash.dispose();
  }
}

void test('a missed jump changes shape at separation and leaves a matching print without scoring', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await Promise.all([initPhysics(), r.load()]);
  const early = miss('early'),
    post = miss('post');
  const stock = r.ponyTexture('flatButtercup');
  for (const id of wipeouts) {
    await r.clinic.prepare(r, id, 'buttercup');
    for (const { s, breakup, hit } of [early, post]) {
      if (!s.bill) assert.fail('Missing booking');
      s.bill = { ...s.bill, wipeout: id };
      s.wreck = breakup;
      const actor = r.clinic.begin(r, s, breakup) ?? assert.fail(id);
      const before = { ...breakup, carnage: undefined };
      const b = controlledBody(breakup) ?? assert.fail('Lost the torso');
      const face = actor.skin(r, b, true)?.label;
      const prefix = 'wipeout-' + id + '-';
      assert.equal(face, prefix + (breakup.jumpMiss === 'early' ? 1 : 2));
      assert.equal(actor.skin(r, b, false)?.label, prefix + '6');
      assert.equal(r.clinic.begin(r, s, before), undefined);
      s.wreck = hit;
      assert.equal(r.clinic.begin(r, s, hit), undefined);
      assert.equal(r.clinic.imprint(r, s)?.texture.label, prefix + '9');
      assert.equal(r.clinic.imprint(r, s)?.jets?.texture.label, prefix + '13');
      r.gentle = true;
      assert.equal(r.clinic.begin(r, s, breakup), undefined);
      assert.equal(r.clinic.imprint(r, s)?.texture, stock);
      r.gentle = false;
      assert.equal(
        r.clinic.imprint(r, { ...s, contentVersion: 10 })?.texture,
        stock,
      );
      assert.equal(
        r.clinic.begin(r, s, breakup)?.skin(r, b, true)?.label,
        face,
      );
      assert.equal(hit.carnage?.retort, undefined);
    }
  }
});

void test('the player outline tracks the broken body before the boot', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await Promise.all([initPhysics(), r.load()]);
  const { s, breakup } = miss('early');
  await r.clinic.prepare(r, 'squeeze', 'buttercup');
  r.w = 390;
  r.h = 660;
  r.zoom = 1;
  r.world.position.set(195 - breakup.focusX, 350 - breakup.focusY);
  s.wreck = breakup;
  paintBodies(r, s, true);
  paintMarker(r, s, true);
  const b = controlledBody(breakup) ?? assert.fail('missing part');
  const body = r.bodySprites.get(b.id) ?? assert.fail('missing skin');
  const outline =
    r.actors.getChildByLabel('player-silhouette') ?? assert.fail();
  assert.equal(outline.rotation, body.rotation);
  assert.equal(body.texture.label, 'wipeout-squeeze-6');
  assert.equal(outline.visible, true);
});

void test('a missed launch plants the shoe and print on the road from the first frozen frame through the final pose', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await Promise.all([initPhysics(), r.load()]);
  await r.prepareLevel('farm', 'buttercup');
  const { s, hit } = miss('early');
  const strike = hit.show?.stomp?.strike ?? assert.fail('missing strike');
  assert.ok(strike.y < -20);
  const before = JSON.stringify(hit);
  const stage = r.cast.finish;
  Object.defineProperties(stage.award, {
    width: { get: () => 180 },
    height: { get: () => 48 },
  });
  const tread = stage.view.getChildByLabel('foot-stage') ?? assert.fail();
  const print = stage.view.getChildByLabel('flattened') ?? assert.fail();
  const road = 660;
  const shot = {
    w: 390,
    h: 734,
    top: 40,
    bottom: 693,
    x: 180,
    y: road + hit.focusY * 1.48,
    zoom: 1.48,
  };
  function sample(time: number) {
    s.wreck = { ...hit, time: strike.at + time };
    r.cast.draw(r, s, undefined, shot);
    assert.equal(stage.view.visible, true);
    assert.equal(print.visible, true);
    assert.equal(tread.visible, !r.reduced);
    if (!r.reduced) return tread.y;
    const boot = stage.view.children.find(
      (p) => p instanceof Sprite && p.visible,
    );
    return boot?.y ?? assert.fail('Missing reduced shoe');
  }
  for (const gentle of [false, true]) {
    for (const reduced of [false, true]) {
      r.reduced = reduced;
      r.gentle = gentle;
      for (const age of [0, 0.03, 0.17, 0.38, 0.47, 0.024, 0]) {
        assert.equal(sample(age), road);
        assert.ok(print.y >= road && print.y < road + 14);
      }
    }
  }
  s.contentVersion = 10;
  assert.ok(Math.abs(sample(0.17) - road - strike.y * shot.zoom) < 1e-6);
  assert.equal(JSON.stringify(hit), before);
  assert.equal(strike.points, 0);
});
