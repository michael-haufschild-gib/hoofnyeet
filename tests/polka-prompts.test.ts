import test from 'node:test';
import assert from 'node:assert/strict';
import { Container } from 'pixi.js';
import { Breakout } from '../lib/game/renderer/wreck/road-face';
import { CrashSkin } from '../lib/game/renderer/wreck/crash-skin';
import { drop } from './support/landing';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import type { WorldId } from '../lib/game/content';
import { createGame, STEP } from '../lib/game/simulation';
import { controlPair } from '../app/arcade/pads';
import { danceAward, danceCue, PolkaBow } from '../lib/game/crew/polka';
import { inkTitle, StarPop } from '../lib/game/crew/ink';
import { bowPose } from '../lib/game/crew/staging';
import { spendKicks, until, wreck } from './support/encore';

function pads(c: CrashWorld, old = false) {
  const s = createGame();
  s.phase = 'landing';
  s.wreck = c.snapshot();
  if (old && s.wreck.show) s.wreck.show = { ...s.wreck.show, polka: undefined };
  return controlPair(s, false);
}

void test('the giant bow follows both actual bodies and disappears on release or a camera handover', async () => {
  await initPhysics();
  const c = wreck('farm', 2);
  const bow = new PolkaBow();
  const title = inkTitle('', 36);
  try {
    const shot = {
      x: 136,
      y: 117,
      w: 320,
      h: 240,
      top: 17,
      bottom: 218,
      zoom: 0.54,
    };
    c.action('secondary');
    spendKicks(c);
    until(c, 2.4);
    assert.equal(danceCue(c.snapshot())?.label, '1. BOUNCE NOW!');
    c.action('primary');
    const before = c.snapshot();
    assert.equal(danceCue(before)?.label, '2. CALL NOW!');
    until(c, 2.6);
    c.action('secondary');
    until(c, 2.93);
    const paired = c.snapshot();
    if (!paired.show) assert.fail('Missing performance');
    assert.equal(danceAward(title, paired.show, 0.53, 0.33), 'call');
    assert.equal(title.text, 'POLKA! +300');
    const guest = paired.bodies.find(
      (body) => body.id === paired.show?.polka?.bodyId,
    );
    if (!guest) assert.fail('Missing friend');
    const pose = bowPose(shot, paired, false);
    if (!pose) assert.fail('Missing bow');
    assert.equal(pose.x, shot.x + ((guest.x - paired.focusX) * shot.zoom) / 2);
    assert.equal(pose.y, shot.y + ((guest.y - paired.focusY) * shot.zoom) / 2);
    assert.equal(
      pose.angle,
      Math.atan2(guest.y - paired.focusY, guest.x - paired.focusX),
    );
    assert.ok(pose.width >= 30 && pose.height >= 24);
    bow.draw(shot, paired, false);
    assert.equal(bow.view.visible, true);
    assert.equal(bow.view.x, pose.x);
    assert.equal(bow.view.y, pose.y);
    assert.equal(bow.view.alpha, 1);
    assert.equal(bowPose(shot, before, false), undefined);
    assert.equal(
      bowPose(shot, { ...paired, focusId: guest.id }, false),
      undefined,
    );
    assert.equal(bowPose(shot, { ...paired, bodies: [] }, false), undefined);
    assert.equal(bowPose(shot, paired, true)?.angle, pose.angle);
    until(c, 3.4);
    bow.draw(shot, c.snapshot(), false);
    assert.equal(bow.view.visible, false);
    bow.draw(shot, paired, true);
    assert.equal(bow.view.visible, true);
    assert.equal(bowPose(shot, c.snapshot(), false), undefined);
    assert.deepEqual(bowPose(shot, paired, false), pose);
  } finally {
    bow.view.destroy({ children: true });
    title.destroy();
    c.dispose();
  }
});

void test('the call-first hint waits for the window, then switches to the left thumb without losing Call access', async () => {
  await initPhysics();
  const c = wreck('candy', 2);
  try {
    c.action('secondary');
    spendKicks(c);
    until(c, 1.5);
    const preview = pads(c);
    assert.equal(preview.secondary.label, 'CALL PORKCHOP');
    assert.equal(preview.secondary.detail, '1 · Ready');
    assert.equal(preview.primary.detail, '2 · Wait');
    assert.equal(preview.secondary.disabled, false);
    assert.equal(preview.secondary.hot, false);
    until(c, 1.85);
    const first = pads(c);
    const vintage = pads(c, true);
    assert.equal(vintage.secondary.detail, '2 on call');
    assert.equal(first.secondary.detail, '1 · Now!');
    assert.equal(first.secondary.hot, true);
    c.action('secondary');
    until(c, 2.12);
    assert.equal(pads(c).primary.detail, '2 · Ready');
    until(c, 2.3);
    assert.equal(pads(c).primary.detail, '2 · Now!');
    assert.equal(pads(c).primary.hot, true);
    c.action('primary');
    assert.equal(c.snapshot().show?.polka?.friend, 'porkchop');
  } finally {
    c.dispose();
  }
});

void test('a following rider lets the perfect bounce lead and leaves a full second-thumb response', async () => {
  await initPhysics();
  const c = wreck('farm', 1);
  try {
    c.action('secondary');
    spendKicks(c);
    until(c, 2.1);
    const before = pads(c);
    assert.equal(before.primary.detail, '1 · Ready');
    assert.equal(before.secondary.detail, '2 · Wait');
    assert.equal(before.secondary.disabled, false);
    until(c, 2.35);
    assert.equal(pads(c).primary.detail, '1 · Now!');
    c.action('primary');
    until(c, 2.93);
    assert.equal(pads(c).secondary.detail, '2 · Now!');
    c.action('secondary');
    assert.equal(c.snapshot().show?.polka?.friend, 'eggatha');
    until(c, 10.4);
    assert.equal(pads(c).secondary.label, 'HONK BACK');
    assert.equal(pads(c).secondary.hot, true);
  } finally {
    c.dispose();
  }
});

void test('the right pad invites waiting through the opening kicks but still allows a fast delivery', async () => {
  await initPhysics();
  const c = wreck('farm', 3);
  try {
    c.action('secondary');
    until(c, 0.73);
    const { secondary } = pads(c);
    assert.equal(secondary.hot, false);
    assert.equal(secondary.disabled, false);
    assert.equal(secondary.detail, 'After kicks');
    c.action('secondary');
    assert.equal(c.snapshot().show?.calls, 1);
  } finally {
    c.dispose();
  }
});

void test('four partners can follow only the visible cues at 15 and 60 Hz with 200 ms thumb reaction', async () => {
  await initPhysics();
  const worlds: WorldId[] = ['farm', 'office'];
  for (const hz of [15, 60])
    for (const world of worlds) {
      const c = wreck(world, 5);
      try {
        c.action('secondary');
        spendKicks(c);
        let first = 0;
        let second = 0;
        while (c.elapsed < 8.6) {
          const pair = pads(c);
          const now = pair.primary.hot && pair.primary.detail.endsWith('Now!');
          const call =
            pair.secondary.hot && pair.secondary.detail.endsWith('Now!');
          first = now ? first + 1 : 0;
          second = call ? second + 1 : 0;
          if (first === 1 + hz / 5) c.action('primary');
          if (second === 1 + hz / 5) c.action('secondary');
          for (let tick = 0; tick < 120 / hz; tick++) c.step(STEP);
        }
        const show = c.snapshot().show;
        assert.equal(show?.perfect, 4);
        assert.equal(show?.calls, 4);
        assert.equal(show?.polka?.chain, 4, world + ' ' + hz);
      } finally {
        c.dispose();
      }
    }
});

void test('the spring reaches a distant guest without stretching the heart over the face', async () => {
  await initPhysics();
  const { wreck } = drop({ version: 10 });
  const bow = new PolkaBow();
  const pop = new StarPop();
  const face = new CrashSkin();
  const hat = new Container();
  const layer = new Breakout();
  try {
    wreck.action('primary');
    until(wreck, 0.2);
    const frame = wreck.snapshot();
    const guest = frame.bodies.find((b) => b.id === frame.show?.polka?.bodyId);
    if (!guest || frame.headId === undefined) assert.fail('Missing dancers');
    guest.x = frame.focusX;
    guest.y = frame.focusY - 800;
    const shot = {
      x: 180,
      y: 320,
      w: 375,
      h: 667,
      top: 0,
      bottom: 540,
      zoom: 1,
    };
    const pose = bowPose(shot, frame, true);
    if (!pose) assert.fail('Missing bow');
    bow.draw(shot, frame, true);
    const silk = bow.view.getChildByLabel('polka-silk');
    const cord = bow.view.getChildByLabel('polka-cord');
    assert.ok(silk && cord?.visible);
    assert.equal(cord.width, pose.width);
    assert.ok(silk.width < 3 * silk.height);
    assert.equal(bow.view.y, pose.y);
    const cast = {
      bodySprites: new Map([[frame.headId, face]]),
      crashHeadwear: { view: hat },
    };
    layer.follow(cast, frame, false, { bow, pop });
    assert.deepEqual(layer.renderLayerChildren, [
      bow.view,
      pop.view,
      face,
      hat,
    ]);
    layer.follow(cast, frame, true, { bow, pop });
    assert.equal(pop.view.parentRenderLayer, null);
    assert.equal(bow.view.parentRenderLayer, null);
    guest.y = frame.focusY - 140;
    bow.draw(shot, frame, true);
    assert.equal(cord.visible, false);
  } finally {
    layer.detachAll();
    layer.destroy();
    bow.view.destroy({ children: true });
    pop.view.destroy({ children: true });
    face.destroy({ children: true });
    hat.destroy();
    wreck.dispose();
  }
});
