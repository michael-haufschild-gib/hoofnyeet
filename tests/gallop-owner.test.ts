import assert from 'node:assert/strict';
import test from 'node:test';
import { Application, DOMAdapter, Texture, TextureSource } from 'pixi.js';
import { act, createGame } from '../lib/game/simulation';
import { ImpactEffects } from '../lib/game/effects/impact-effects';
import { recordPerkEvent } from '../lib/game/effects/motion/perk-motion';

void test('the live effect owner routes run inputs behind the rig on the recorded scene clock and resets cleanly', (t) => {
  // No GPU is available here. Keep the real owner, filters and effect timeline.
  const original = DOMAdapter.get();
  t.after(() => DOMAdapter.set(original));
  DOMAdapter.set({
    ...original,
    createCanvas: () => ({
      getContext: () => null,
      dispatchEvent: () => true,
      width: 16,
      height: 16,
    }),
  });
  const app = new Application();
  Object.assign(app, {
    renderer: {
      generateTexture: () =>
        new Texture({ source: new TextureSource({ width: 32, height: 32 }) }),
    },
  });
  const owner = new ImpactEffects(app.renderer, {});
  const world = app.stage;
  world.addChild(owner.backdrop, owner.container);
  t.after(() => world.destroy({ children: true }));
  const s = createGame();
  s.phase = 'runup';
  s.time = 5;
  s.x = 239;
  act(s, 'primary');
  const tap = s.events.pop();
  if (!tap) assert.fail('Expected a real tap from the simulation');
  owner.event({ ...recordPerkEvent(tap, s), time: 75 }, false, false);
  owner.update(s.time + 0.1, s, false, world);
  const flash = owner.gallop.getChildByLabel('heel-pop', true);
  if (!flash) assert.fail('Missing tap trail');
  assert.equal(owner.gallop.parent, owner.backdrop);
  assert.ok(flash.visible && flash.alpha > 0.5);
  assert.equal(owner.shakeAt(s.time + 0.1), 0);
  assert.equal(owner.lens.filter.enabled, false);
  owner.reset();
  owner.update(s.time + 0.1, s, false, world);
  assert.equal(flash.visible, false);
  owner.dispose();
  assert.equal(owner.gallop.destroyed, true);
});
