import { gallopToStar } from './support/takeoff';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { CanvasTextMetrics, Mesh, type Sprite } from 'pixi.js';
import {
  BENT_LEG,
  LEG_HIPS,
  LEG_SIZE,
  artGeometry,
} from '../lib/game/art/geometry';
import { ponyPose } from '../lib/game/art/pose';
import { modifiers } from '../lib/game/content';
import { sceneRate } from '../lib/game/data/motion-clock';
import { composeFrame } from '../lib/game/renderer/frame';
import { paintShadows } from '../lib/game/renderer/crowd-layer';
import {
  act,
  createClock,
  createGame,
  jumpTarget,
  stepGame,
  TRACK,
} from '../lib/game/simulation';
import { theatre } from './renderer-theatre';
import { body, pile } from './support/marker';

type Jump = 'normal' | 'late' | 'long' | 'assisted';

function jump(mode: Jump) {
  const s = createGame();
  Object.assign(s, {
    reactive: true,
    phase: 'runup',
    equipment: ['spring', 'magnet'],
  });
  if (mode === 'long' || mode === 'assisted') s.contentVersion = 10;
  if (mode === 'normal') gallopToStar(s);
  if (mode === 'late') {
    while (s.x < jumpTarget(s).end - s.speed * 0.01) {
      stepGame(s);
    }
  }
  if (mode === 'long') act(s, 'primary');
  act(s, 'secondary');
  if (mode === 'assisted') {
    while (s.phaseTime < 0.42) stepGame(s);
    act(s, 'primary');
  }
  assert.equal(s.phase, 'approach');
  assert.ok((s.launchSpan ?? 0) >= TRACK.width / 2);
  return s;
}

function strike(mode: Jump) {
  const s = jump(mode);
  while (s.phase === 'approach') stepGame(s);
  assert.equal(s.phase, 'compression');
  return s;
}

// Read the drawn mesh between vertices, independently of the rig solver.
function top(tongue: Mesh, x: number) {
  const p = tongue.geometry.positions;
  for (let i = 4; i < p.length; i += 4) {
    const left = p[i - 4] ?? NaN,
      right = p[i] ?? NaN;
    if (x < left || x > right) continue;
    const u = (x - left) / (right - left);
    return (p[i - 3] ?? NaN) * (1 - u) + (p[i + 1] ?? NaN) * u;
  }
  return Infinity;
}

async function stage(t: TestContext) {
  const { r } = theatre(t);
  t.mock.method(CanvasTextMetrics, 'measureText', () => ({
    width: 84,
    height: 32,
  }));
  await r.load();
  t.after(() => r.dispose());
  Object.assign(r, { w: 320, h: 471, hudInset: 126 });
  const bed = r.world.getChildByLabel('tongue-bed', true);
  const tongue = bed instanceof Mesh ? bed : assert.fail('Missing tongue');
  function depth(part: Sprite, art: string) {
    let deepest = -Infinity;
    for (const [u, v] of artGeometry(art).hull) {
      if (u === undefined || v === undefined)
        assert.fail('Missing painted outline');
      const point = part.toGlobal({
        x: (u - part.anchor.x) * part.texture.width,
        y: (v - part.anchor.y) * part.texture.height,
      });
      const { x, y } = tongue.toLocal(point);
      deepest = Math.max(deepest, y - top(tongue, x));
    }
    return deepest;
  }
  function draw(s: ReturnType<typeof createGame>, hz: number) {
    composeFrame(r, s, 1 / hz, s.time);
    const parts = r.ponyParts;
    const feet = LEG_HIPS.map(({ key }) => {
      const leg = parts[key];
      if (!leg) assert.fail('Missing leg ' + key);
      return depth(
        leg,
        leg.texture === r.ponyTexture('bentLeg') ? 'bentLeg' : 'straightLeg',
      );
    });
    const sole = parts.frontLeg2,
      shoe = r.gear['magnetic-horseshoe'];
    assert.ok(sole && shoe?.visible && parts.torso);
    const p = sole.toGlobal({
      x: 0,
      y: (0.985 - sole.anchor.y) * sole.texture.height,
    });
    const q = shoe.getGlobalPosition();
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 0.001);
    return { feet, belly: depth(parts.torso, 'torso'), body: r.pony.y };
  }
  function release(s: ReturnType<typeof strike>) {
    s.bill = { opening: 'cinema', apex: 'rally', finale: 'surgery' };
    while (s.phase === 'compression') {
      if (s.phaseTime > 0.4) draw(s, 120);
      stepGame(s);
    }
  }

  return { r, draw, release };
}

void test('the spring takes weight through a front and a rear hoof right down to the deepest squash', async (t) => {
  const { r, draw } = await stage(t);
  for (const mode of ['normal', 'long', 'late', 'assisted'] as const) {
    r.reduced = mode === 'assisted';
    const hz = mode === 'normal' ? 60 : 15;
    const s = jump(mode),
      clock = createClock();
    const bodies = [];
    while (s.phase === 'approach' || s.phase === 'compression') {
      if (
        s.phase === 'compression' ||
        (s.vy > 0 && s.y <= TRACK.surface && s.x > TRACK.trampoline - 65)
      ) {
        const { feet, belly, body } = draw(s, hz);
        assert.ok(
          Math.max(...feet) < 0.25,
          mode + ' under tongue ' + Math.max(...feet),
        );
        if (s.phase === 'compression') {
          bodies.push(body);
          assert.ok(
            Math.max(...feet.slice(0, 2)) > -0.7,
            'rear support ' + feet,
          );
          assert.ok(Math.max(...feet.slice(2)) > -0.7, 'front support ' + feet);
          assert.ok(belly < 0);
        }
      }
      clock.advance(s, 1 / hz, undefined, sceneRate);
    }
    assert.ok(bodies.length >= 5);
    assert.ok(Math.max(...bodies) - Math.min(...bodies) > 18);
  }
});

void test('a buck and a bite together leave a brace under the belly and both near legs free', async (t) => {
  const { r, draw } = await stage(t);
  for (const reduced of [false, true]) {
    r.reduced = reduced;
    const s = strike('long');
    for (let i = 0; i < 16; i++) stepGame(s);
    act(s, 'primary');
    act(s, 'secondary');
    let kick = 0,
      reach = 0;
    while (s.phase === 'compression') {
      const { feet, belly } = draw(s, 120);
      assert.ok(belly < 0, 'belly crosses the gumline ' + belly);
      assert.ok(
        Math.max(...feet) < 0.25 && Math.max(...feet) > -0.7,
        'lost support ' + feet,
      );
      const raw = ponyPose(s, s.time, reduced);
      assert.equal(r.ponyParts.backLeg2?.rotation, raw.legs[1]);
      assert.equal(r.ponyParts.frontLeg2?.rotation, raw.legs[3]);
      kick = Math.max(kick, r.ponyParts.backLeg2?.rotation ?? 0);
      reach = Math.min(reach, r.ponyParts.frontLeg2?.rotation ?? 0);
      stepGame(s);
    }
    // The simplified gait starts the right foreleg farther back.
    assert.ok(kick > 1.7 && reach < (reduced ? -1.2 : -2.7));
  }
});

void test('the first stretched flight pose clears the tongue after foreground magnification', async (t) => {
  const { r, draw, release } = await stage(t);
  for (const reduced of [false, true]) {
    Object.assign(r, {
      w: 568,
      h: 255,
      hudInset: 80,
      reduced,
      initialized: false,
    });
    const s = strike('normal');
    release(s);
    const atRest = r.pony.y;
    for (let i = 0; i < 16; i++) {
      const { feet } = draw(s, 120);
      assert.ok(
        Math.max(...feet) < 0.25,
        'release under tongue ' + Math.max(...feet),
      );
      if (i >= 8) assert.ok(Math.max(...feet) < -6, 'release dragging ' + feet);
      stepGame(s);
    }
    assert.ok(r.pony.y < atRest - 8);
  }
});

void test('the ground cast stays on the road as the tongue shade loads, bows and clears', async (t) => {
  const { r } = await stage(t);
  r.zoom = 1;
  r.world.position.set(160 - TRACK.trampoline, 380);
  const s = strike('normal');
  function ink() {
    r.world.x = 160 - s.x;
    paintShadows(r, s, false, s.x);
    const fills = r.shadow.context.instructions.flatMap((mark) => {
      if (mark.action !== 'fill') return [];
      const { minY, maxY } = mark.data.path.bounds;
      return [{ minY, maxY, alpha: mark.data.style.alpha }];
    });
    const cast = fills.find((f) => f.maxY > 0);
    assert.ok(cast && Math.abs(cast.maxY + cast.minY - 4) < 0.01);
    return fills.find((f) => f.maxY < 0);
  }
  const strikeShade = ink();
  assert.ok(strikeShade && Math.abs(strikeShade.minY - TRACK.surface) < 2);
  while (s.phaseTime < 0.24) stepGame(s);
  const loaded = ink();
  assert.ok(loaded && loaded.maxY > s.y && loaded.maxY < s.y + 10);
  assert.ok(loaded.minY > strikeShade.minY && loaded.alpha > strikeShade.alpha);
  while (s.phase === 'compression') stepGame(s);
  const lift = ink();
  assert.ok(lift && Math.abs(lift.minY - strikeShade.minY) < 0.1);
  while (s.phaseTime < 0.34) stepGame(s);
  assert.equal(ink(), undefined);
});

void test('road shade follows height, rotation and the final stomp, in either playback direction', async (t) => {
  const { r } = await stage(t);
  const s = createGame();
  s.contentVersion = 10;
  s.x = 150;
  r.world.position.set(0, 290);
  for (const p of r.courseProps) p.visible = false;
  function ink() {
    paintShadows(r, s, !!s.wreck, s.x);
    const mark = r.shadow.context.instructions[0];
    if (mark?.action !== 'fill') assert.fail('Missing road contact');
    const bounds = r.shadow.getBounds();
    return { span: bounds.width, alpha: mark.data.style.alpha };
  }
  s.phase = 'runup';
  const feet = ink();
  s.phase = 'flight';
  s.y = -390;
  const soaring = ink();
  assert.ok(soaring.alpha < feet.alpha / 2 && soaring.span < feet.span);
  s.y = 0;
  assert.deepEqual(ink(), feet);
  s.phase = 'landing';
  s.wreck = pile();
  const leg = { ...body(5, 'straightLeg', 150, -9), w: 24, h: 84 };
  s.wreck.bodies = [leg];
  for (const z of [1, 0.39, 0.85, 1.4]) {
    r.zoom = z;
    r.world.scale.set(z);
    leg.angle = 0;
    const vertical = ink();
    leg.angle = Math.PI / 2;
    const flat = ink();
    assert.ok(flat.span > 2 * vertical.span);
    leg.alpha = 0.5;
    assert.equal(ink().alpha, flat.alpha / 2);
    leg.alpha = 0;
    paintShadows(r, s, true, s.x);
    assert.equal(r.shadow.context.instructions.length, 0);
    leg.alpha = 1;
    assert.deepEqual(ink(), flat);
  }
});

void test('an archived rim strike bears on the inside leg without the belly crossing the high end', async (t) => {
  const { draw } = await stage(t);
  for (const offset of [-78, 78]) {
    const s = createGame();
    Object.assign(s, {
      phase: 'runup',
      speed: 310,
      reactive: true,
      contentVersion: 9,
      equipment: ['spring', 'magnet'],
    });
    s.x = jumpTarget(s).center + offset;
    act(s, 'secondary');
    while (s.phase === 'approach') stepGame(s);
    assert.equal(s.phase, 'compression');
    assert.equal(s.takeoffError, offset);
    while (s.phase === 'compression') {
      const { feet, belly } = draw(s, 120);
      assert.ok(belly < 0, 'inside edge at belly ' + belly);
      assert.ok(Math.abs(Math.max(...feet)) < 0.7, 'inside support ' + feet);
      stepGame(s);
    }
  }
});

void test('an immediate disco turn gets the full stroke back as the rear leg clears the rim', async (t) => {
  const { r, draw, release } = await stage(t);
  Object.assign(r, { w: 667, h: 310, hudInset: 80 });
  const s = strike('late');
  s.ability = 'disco';
  s.equipment = ['disco', 'acrobat', 'magnet'];
  s.mod = modifiers(s.equipment, s.world);
  release(s);
  act(s, 'primary');
  act(s, 'secondary');
  let cleared = 0;
  // At a walking edge strike it takes longer to clear the far post.
  for (let i = 0; i < 80 && cleared < 12; i++) {
    draw(s, 120);
    const leg = r.ponyParts.backLeg2;
    if (!leg) assert.fail('No heel');
    const x = r.world.toLocal({ x: leg.getBounds().minX, y: 0 }).x;
    if (x > TRACK.trampoline + TRACK.width / 2 + 18) {
      const size = ponyPose(s, s.time).folded & 2 ? BENT_LEG : LEG_SIZE;
      assert.ok(
        Math.abs(leg.height - size.height) < 0.01,
        'a floating rim shortened the heel by ' + (size.height - leg.height),
      );
      cleared++;
    }
    stepGame(s);
  }
  assert.ok(cleared > 1);
});
