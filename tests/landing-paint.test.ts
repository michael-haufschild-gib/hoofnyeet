import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { DOMAdapter, Texture } from 'pixi.js';
import { CrashWorld } from '../lib/game/crash';
import { CarnageEffects } from '../lib/game/effects/slapstick/carnage-effects';
import { createGame } from '../lib/game/game-state';
import { poseSubject } from '../lib/game/renderer/camera-stage';
import { paintBodies } from '../lib/game/renderer/wreck-layer';
import { CrashSkin } from '../lib/game/renderer/wreck/crash-skin';
import { newRun } from '../lib/game/run';
import { theatre } from './renderer-theatre';
import { arena } from './support/arena';
import { pile } from './support/marker';

async function stage(t: TestContext) {
  const run = newRun('quick', 762817929);
  run.world = 'moon';
  run.ability = 'eject';
  run.passives = ['wings', 'feather', 'beans'];
  const { game, draw } = await arena(t, run);
  const r = game.renderer;
  t.mock.method(DOMAdapter.get(), 'createCanvas', () => ({
    getContext: () => null,
    dispatchEvent: () => true,
    width: 8,
    height: 8,
  }));
  for (const part of [
    'cube',
    'offended-head',
    'torso',
    'tail',
    'eye',
    'bone',
    'droplet',
  ])
    r.textures[part] = Texture.WHITE;
  const effects = new CarnageEffects(r.textures);
  r.carnageEffects = effects;
  t.after(() => {
    effects.dispose();
    effects.front.destroy({ children: true });
    effects.behind.destroy({ children: true });
    r.app.stage.destroy({ children: true });
  });
  const clean = effects.stats();
  const poses = t.mock.method(CrashWorld.prototype, 'snapshot');
  const skins = t.mock.method(CrashSkin.prototype, 'bend');
  const paint = t.mock.method(effects, 'update');
  const render = t.mock.method(r.app, 'render', () => {});
  function cleared() {
    assert.equal(draw.mock.callCount(), 0);
    assert.equal(render.mock.callCount(), 0);
    assert.deepEqual(effects.stats(), clean);
    assert.equal(r.actors.children.length, 0);
    assert.equal(r.bodySprites.size, 0);
    for (const call of skins.mock.calls) {
      assert.ok(call.this instanceof CrashSkin);
      assert.equal(call.this.destroyed, true);
    }
    assert.equal(r.lastTime, null);
    assert.equal(game.state.wreck, null);
    assert.equal(game.crash, null);
  }
  return { game, run, r, skins, paint, poses, cleared };
}

void test('the first physics pose dresses the wreck and sprays once without presenting or retaining it', async (t) => {
  const { game, run, skins, paint, poses, cleared } = await stage(t);
  await game.launch();
  assert.equal(game.error, '');
  assert.equal(run.attempt, 1);
  assert.equal(poses.mock.callCount(), 1);
  assert.equal(paint.mock.callCount(), 1);
  assert.ok(skins.mock.callCount() > 0);
  const sample = paint.mock.calls[0]?.arguments[0];
  assert.notEqual(sample, game.state);
  assert.equal(sample?.wreck, poses.mock.calls[0]?.result);
  assert.equal(skins.mock.calls[0]?.arguments[0], sample?.wreck);
  cleared();
  await game.launch();
  assert.equal(run.attempt, 2);
  assert.equal(paint.mock.callCount(), 1);
  cleared();
});

void test('Back between the native solve and paint cancels that picture', async (t) => {
  const { game, run, paint, cleared } = await stage(t);
  const done = Promise.withResolvers<void>();
  const release = t.mock.method(CrashWorld.prototype, 'dispose');
  release.mock.mockImplementationOnce(function (this: CrashWorld) {
    release.mock.restore();
    this.dispose();
    done.resolve();
  });
  const pending = game.launch();
  await done.promise;
  game.home();
  await pending;
  assert.equal(run.attempt, 0);
  assert.equal(paint.mock.callCount(), 0);
  game.run = run;
  game.screen = 'briefing';
  await game.launch();
  assert.equal(paint.mock.callCount(), 1);
  cleared();
});

void test('a failed coat of ink releases every skin and permits a clean retry', async (t) => {
  const { game, run, paint, skins, cleared } = await stage(t);
  paint.mock.mockImplementationOnce(() => {
    throw new Error('Missing ink');
  });
  await game.launch();
  assert.equal(game.error, 'Missing ink');
  assert.ok(skins.mock.callCount() > 0);
  assert.equal(run.attempt, 0);
  cleared();
  await game.launch();
  assert.equal(game.error, '');
  assert.equal(run.attempt, 1);
  assert.equal(paint.mock.callCount(), 2);
  cleared();
});

void test('a previous picture and its sprites survive preparing another course', async (t) => {
  const { game, r, paint } = await stage(t);
  const old = r.actors.addChild(new CrashSkin());
  r.bodySprites.set(9, old);
  await game.launch();
  assert.equal(game.error, '');
  assert.equal(paint.mock.callCount(), 0);
  assert.equal(r.bodySprites.get(9), old);
  assert.equal(old.destroyed, false);
  old.destroy();
});

void test('disposing mid-crash retires the parked rig and every offscreen skin', async (t) => {
  const { r } = theatre(t);
  await r.load();
  const s = createGame();
  s.phase = 'landing';
  s.wreck = pile();
  r.world.x = -4000;
  poseSubject(r, s, s.time, true, false, s.x);
  paintBodies(r, s, true);
  const skins = [...r.bodySprites.values()];
  assert.equal(skins.length, s.wreck.bodies.length);
  assert.equal(r.pony.parent, null);
  assert.equal(r.bodySprites.get(7)?.parent, null);
  assert.equal(r.bodySprites.get(12)?.parent, r.actors);
  const coat = r.pony.getChildByLabel('spine-body');
  r.dispose();
  assert.equal(coat?.destroyed, true);
  assert.equal(r.pony.destroyed, true);
  assert.equal(r.bodySprites.size, 0);
  assert.ok(skins.every((body) => body.destroyed));
});
