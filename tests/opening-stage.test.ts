import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  Mesh,
  Sprite,
  type Container,
  type GlProgram,
  type Shader,
} from 'pixi.js';
import { theatre } from './renderer-theatre';
import type { Playbill } from '../lib/game/acts/casting';
import { matinees } from '../lib/game/acts/openings';
import { createGame } from '../lib/game/game-state';
import { OpeningShow, openingSheets } from '../lib/game/weather/opening/show';

const bill: Playbill = {
  opening: 'specimen',
  stunt: 'bubbles',
  apex: 'shoal',
  finale: 'carriage',
};

void test('only the booked program warms, its first drawing is reused, and restoration selects the native WebGL dialect', async (t) => {
  const { r, restore } = theatre(t);
  t.after(() => r.dispose());
  const driver = r.app.renderer;
  if (!('gl' in driver)) assert.fail('WebGL required');
  const hidden: GlProgram[] = [];
  const live: GlProgram[] = [];
  const context = { webGLVersion: 2 };
  Object.assign(driver.gl, { flush() {} });
  Object.assign(driver, {
    context,
    render({ container }: { container: Container }) {
      for (const child of container.children)
        if (child instanceof Mesh && child.shader?.resources.cue)
          hidden.push(child.shader.glProgram);
    },
  });
  t.mock.method(driver.shader, 'bind', (shader: Shader) => {
    if (shader.resources.cue) live.push(shader.glProgram);
  });
  await r.load('farm', new AbortController().signal, {
    ability: 'spring',
    bill,
  });
  assert.equal(hidden.length, 1);
  assert.equal(live.length, 0);
  const prepare = (ticket: Playbill) =>
    r.prepareLevel('farm', 'buttercup', undefined, 'spring', undefined, ticket);
  const proof = () => {
    const patch = r.weather?.firstPaint(r.scene);
    const count = patch?.sky.children.length ?? 0;
    patch?.destroy();
    return count;
  };
  await prepare(bill);
  assert.equal(live.length, 1);
  assert.equal(live[0], hidden[0]);
  assert.equal(proof(), 1);
  await prepare(bill);
  assert.equal(proof(), 0);
  assert.equal(live.length, 1);
  for (const version of [1, 2]) {
    context.webGLVersion = version;
    restore();
    await prepare(bill);
    assert.equal(
      live.at(-1)?.fragment?.startsWith('#version 300 es'),
      version === 2,
    );
    assert.equal(proof(), 1);
  }
  const actor = r.scene.getChildByLabel('opening-specimen', true);
  assert.ok(actor instanceof Mesh);
  await prepare({ ...bill, opening: 'fuse' });
  assert.equal(actor.destroyed, true);
  await prepare({ ...bill, opening: 'slushie' });
  assert.equal(proof(), 1);
  assert.equal(
    r.scene.getChildByLabel('opening-stage', true)?.children.length,
    3,
  );
});

void test('a selected hero gets first dibs on existing illustration lanes while course loading still uses just the resident miniatures', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const first = openingSheets(bill.opening).map(
    (name) => '/arcade/' + name + '.webp',
  );
  assert.equal(first.length, 2);
  const paths: string[] = [];
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork, 'load', (name: string) => {
    paths.push(name);
    return load(name);
  });
  await r.load();
  await r.prepareLevel(
    'farm',
    'buttercup',
    undefined,
    'spring',
    undefined,
    bill,
  );
  assert.equal(
    paths.some((p) => first.includes(p)),
    false,
  );
  paths.length = 0;
  const detail = r.prepareCompany();
  assert.deepEqual(paths.slice(0, 2), first);
  await detail;
  assert.equal(new Set(paths).size, paths.length);
});

function sprites(node: Container) {
  const pools = node.children.filter((c) => !(c instanceof Mesh));
  return pools.flatMap((layer) =>
    layer.children.flatMap((actor) =>
      actor instanceof Sprite && actor.visible
        ? [
            {
              key: actor.texture.label,
              x: actor.x,
              y: actor.y,
              rotation: actor.rotation,
              alpha: actor.alpha,
            },
          ]
        : [],
    ),
  );
}

const viscera = new Set([
  'droplet',
  'jam',
  'skin',
  'brain',
  'brainRunner',
  'gutPlunger',
  'eye',
  'strayEye',
  'tooth',
  'heart',
  'bloodshot',
  'bone',
  'cleanBones',
  'angrySteak',
  'snotRocket',
  'sausage',
  'intestines',
  'mutation',
  'kidney',
  'parasol',
  'wiener',
  'palePig',
]);

/** An opening show on an empty stage, and the jump it accompanies. */
async function launchPad(t: TestContext) {
  const { r } = theatre(t);
  await r.load();
  const show = new OpeningShow(r.textures);
  t.after(() => {
    show.dispose();
    r.dispose();
  });
  return { r, show, s: createGame() };
}

void test('all guests survive a reverse seek, quiet motion parks the debris, and clean mode keeps the anatomical cutouts off stage', async (t) => {
  const { r, s, show } = await launchPad(t);
  Object.assign(s, {
    phase: 'flight',
    phaseTime: 0.35,
    quality: 1,
    seed: 5723,
  });
  for (const role of matinees) {
    const draw = (at: number, clean = false, quiet = false) => {
      r.gentle = clean;
      r.reduced = quiet;
      show.draw(r, s, at, role);
      return sprites(show.view);
    };
    const live = draw(3.28);
    const clean = draw(3.28, true);
    const quiet = draw(3.28, true, true);
    assert.ok(live.length >= 7 && live.length <= 20, role);
    assert.ok(
      clean.every((sprite) => sprite.key && !viscera.has(sprite.key)),
      role,
    );
    assert.ok(quiet.length < clean.length, role);
    assert.deepEqual(draw(71, true, true), quiet, role);
    assert.deepEqual(draw(3.28), live, role);
    s.phaseTime = 0.025;
    assert.ok(
      draw(2.94, true).every(({ key }) => key && !viscera.has(key)),
      role,
    );
    s.phaseTime = 0.35;
  }
});

void test('every opening act pops up in one piece and leaves by shrinking, and only a calm screen dissolves it', async (t) => {
  const { r, s, show } = await launchPad(t);
  Object.assign(s, { phase: 'flight', quality: 1, seed: 5723 });
  for (const role of matinees) {
    const draw = (phaseTime: number, quiet = false) => {
      r.reduced = quiet;
      s.phaseTime = phaseTime;
      show.draw(r, s, 3.28, role);
      return { alpha: show.view.alpha, size: show.view.scale.x };
    };
    const whole = draw(1.8);
    const halfway = draw(2.14);
    assert.equal(halfway.alpha, 1, role);
    assert.ok(halfway.size < whole.size * 0.85, role);
    const calm = draw(2.14, true);
    assert.ok(calm.alpha > 0.3 && calm.alpha < 0.7, role + calm.alpha);
    assert.ok(calm.size > draw(1.8, true).size * 0.99, role);
  }
});
