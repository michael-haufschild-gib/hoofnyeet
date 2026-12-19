import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { Container, Mesh, Text, type GenerateTextureOptions } from 'pixi.js';
import type { Playbill } from '../lib/game/acts/casting';
import { assertStage, theatre } from './renderer-theatre';

function course(t: TestContext) {
  const stage = theatre(t);
  const { r, session } = stage;
  t.after(() => r.dispose());
  const renderer = r.app.renderer;
  if (!('gl' in renderer)) assert.fail('Expected WebGL');
  const draws: Container[] = [];
  const flush = t.mock.fn();
  Object.assign(renderer, {
    render({ container }: { container: Container }) {
      draws.push(container);
    },
  });
  Object.assign(renderer.gl, { flush });
  session.preparation = { world: 'farm', progress: 0, failed: false };
  session.preparing = new AbortController();
  return { ...stage, gl: renderer.gl, draws, flush };
}

void test('a cold course submits its first display pipelines while the sheets are in transit', async (t) => {
  const { gl, r, session, draws, flush, generated } = course(t);
  // The modern context also has a fence after the complete upload.
  Object.assign(gl, { fenceSync: () => null });
  const loading = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork, 'load', async (path: string) => {
    if (path === '/arcade/weather.webp') {
      loading.resolve();
      await release.promise;
    }
    return load(path);
  });
  const assembly = session.prepareRenderer();
  await loading.promise;
  await nextTurn();
  const waiting = {
    ready: r.ready,
    draws: draws.length,
    flushes: flush.mock.callCount(),
    destroyed: draws[0]?.destroyed,
    untended: generated.filter((texture) => !texture.destroyed).length,
  };
  release.resolve();
  await assembly;
  assert.deepEqual(waiting, {
    ready: false,
    draws: 1,
    flushes: 1,
    destroyed: true,
    untended: 0,
  });
  assertStage(r);
  assert.equal(r.ready, true);
});

void test('Back during asset discovery preserves shared scene assembly and skips the hidden display pass', async (t) => {
  const { r, session, draws, flush } = course(t);
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork, 'load', (path: string) => {
    if (path === '/arcade/weather.webp') session.preparing?.abort();
    return load(path);
  });
  await session.prepareRenderer();
  assert.equal(r.ready, true);
  assert.equal(draws.length, 0);
  assert.equal(flush.mock.callCount(), 0);
});

void test('a wardrobe preview never touches the display buffer while loading', async (t) => {
  const { session, draws, flush } = course(t);
  session.preparation = null;
  session.preparing = undefined;
  await session.prepareRenderer();
  assert.equal(draws.length, 0);
  assert.equal(flush.mock.callCount(), 0);
});

void test('a failed display pass releases its temporary graph and allows retry on the same context', async (t) => {
  const { session, r, generated, draws, resets, init } = course(t);
  t.mock.method(
    r.app.renderer,
    'render',
    ({ container }: { container: Container }) => {
      draws.push(container);
      throw new Error('Display preparation failed');
    },
    { times: 1 },
  );
  await assert.rejects(session.prepareRenderer(), /Display preparation failed/);
  assert.equal(r.ready, false);
  assert.equal(draws[0]?.destroyed, true);
  assert.equal(
    generated.every((target) => target.destroyed),
    true,
  );
  assert.equal(resets(), 1);
  await session.prepareRenderer();
  assert.equal(init.mock.callCount(), 1);
  assert.equal(draws.length, 2);
  assert.equal(r.ready, true);
});

function programs(...layers: Container[]) {
  const effects = new Set<string>();
  for (const layer of layers) {
    for (const child of layer.children) {
      if (!(child instanceof Mesh) || !child.shader) continue;
      for (const resource of Object.getOwnPropertyNames(child.shader.resources))
        effects.add(resource);
    }
  }
  return effects;
}

const weather = [
  'heat',
  'rain',
  'charge',
  'actor',
  'plasma',
  'optics',
  'reflections',
  'singer',
];
const quiet: Playbill = {
  opening: 'bubbles',
  apex: 'rally',
  finale: 'surgery',
};
const storm: Playbill = { ...quiet, opening: 'inspector' };
const invasion: Playbill = {
  opening: 'saucer',
  apex: 'witness',
  finale: 'opera',
};

for (const [bill, expected] of [
  [undefined, weather],
  [quiet, []],
  [storm, ['heat', 'rain', 'charge', 'actor', 'reflections']],
  [invasion, ['heat', 'plasma', 'optics', 'singer']],
] as const) {
  void test(`the hidden canvas warms the booked actors before the first kick (${bill?.opening ?? 'legacy'})`, async (t) => {
    const { session, r } = course(t);
    const effects = new Set<string>();
    t.mock.method(
      r.app.renderer,
      'render',
      ({ container }: { container: Container }) => {
        for (const resource of programs(container)) effects.add(resource);
      },
    );
    await session.prepareRenderer(bill && { ability: 'spring', bill });
    assert.ok(effects.has('glass'));
    assert.deepEqual(
      weather.filter((key) => effects.has(key)),
      expected,
    );
  });
}

void test('the live canvas warms only new actors, restores booked ones, and keeps cancelled bookings available', async (t) => {
  const { session, r, restore } = course(t);
  await session.prepareRenderer({ ability: 'spring', bill: quiet });
  const prepare = (bill: Playbill) =>
    r.prepareLevel('farm', 'buttercup', undefined, 'spring', undefined, bill);
  function paint() {
    const proof = r.weather?.firstPaint(r.scene);
    if (!proof) return [];
    try {
      const effects = programs(proof.sky, proof.ground);
      return weather.filter((key) => effects.has(key));
    } finally {
      proof.destroy();
    }
  }
  await prepare(quiet);
  assert.deepEqual(paint(), []);
  await prepare(storm);
  await prepare(quiet);
  assert.deepEqual(paint(), []);
  await prepare(storm);
  assert.deepEqual(paint(), ['heat', 'rain', 'charge', 'actor', 'reflections']);
  await prepare(invasion);
  assert.deepEqual(paint(), ['plasma', 'optics', 'singer']);
  await prepare(storm);
  assert.deepEqual(paint(), []);
  restore();
  await prepare(invasion);
  assert.deepEqual(paint(), ['heat', 'plasma', 'optics', 'singer']);
});

void test('WebGL1 submits the hidden canvas before switching to filter targets', async (t) => {
  const { session, generated, draws, flush } = course(t);
  const phases: [number, number][] = [];
  flush.mock.mockImplementation(() => {
    phases.push([draws.length, generated.length]);
  });
  await session.prepareRenderer();
  assert.deepEqual(phases[0], [1, 0]);
  assert.equal(phases.length, 2);
  assert.ok(
    phases.some(([, targets]) => targets > 0),
    'offscreen pipelines were submitted too',
  );
});

void test('a cold show starts its booked guest plates with the cast and keeps each decoded copy', async (t) => {
  const { r, session } = course(t);
  const kit = {
    ability: 'dynamite',
    bill: { opening: 'saucer', apex: 'rally', finale: 'invasion' },
  } as const;
  const requests: string[] = [];
  const cast = Promise.withResolvers<void>();
  const hold = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork, 'load', async (path: string) => {
    requests.push(path);
    if (path === '/arcade/weather.webp') {
      cast.resolve();
      await hold.promise;
    }
    return load(path);
  });
  const pending = session.prepareRenderer(kit);
  await Promise.race([cast.promise, pending]);
  const before = requests.slice();
  hold.resolve();
  await pending;
  await r.prepareLevel(
    'farm',
    'buttercup',
    undefined,
    kit.ability,
    undefined,
    kit.bill,
  );
  for (const path of [
    '/arcade/kit-saucer.webp',
    '/arcade/kit-rally.webp',
    '/arcade/lodger-2.webp',
    '/art/carnage/nuclear-cloud.webp',
  ]) {
    assert.equal(before.includes(path), true, 'late start: ' + path);
    assert.equal(requests.filter((p) => p === path).length, 1, path);
  }
  assert.equal(requests.includes('/arcade/kit-surgery.webp'), false);
});

void test('a cancelled guest download leaves the wardrobe usable and a later booking retries that plate', async (t) => {
  const { session, r } = course(t);
  const kit = {
    ability: 'honk',
    bill: { opening: 'bubbles', apex: 'cannon', finale: 'surgery' },
  } as const;
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  let requests = 0;
  t.mock.method(r.artwork, 'load', async (path: string) => {
    if (path === '/arcade/kit-surgery.webp' && ++requests === 1) {
      requested.resolve();
      await release.promise;
      throw new Error('Missed appointment');
    }
    return load(path);
  });
  const pending = session.prepareRenderer(kit);
  await Promise.race([requested.promise, pending]);
  session.preparing?.abort();
  session.preparation = null;
  const preview = await session.prepareRenderer();
  release.resolve();
  await assert.rejects(pending, /Missed appointment/);
  assert.equal(preview.ready, true);
  assert.equal(r.textures.surgeon, undefined);
  await r.prepareLevel(
    'farm',
    'buttercup',
    undefined,
    kit.ability,
    undefined,
    kit.bill,
  );
  assert.equal(requests, 2);
  assert.equal(r.textures.frank?.frame.top, 256);
});

void test('only a scene preview asks for the fallback print before a course is picked', async (t) => {
  const { session, r } = theatre(t);
  t.after(() => r.dispose());
  await session.prepareRenderer();
  assert.equal(r.backgrounds.size, 0, 'wardrobe needs no scenery');
  await r.loadWorld('farm', 'preview');
  const print = r.backgrounds.get('farm');
  if (!print) assert.fail('Inspection preview missing');
  assert.equal(r.bgSprites[0].texture, print);
  assert.equal(r.textures.heart?.frame.width, 125);
  assert.equal(r.textures.heart?.orig.width, 166);
  assert.equal(r.textures['astronaut-helmet'], undefined);
  assert.equal(r.textures['stomp-farm'], undefined);
});

void test('the first bounce reuses its hidden print after an interrupted warmup', async (t) => {
  const { r, session, restore } = course(t);
  await session.prepareRenderer();
  const renderer = r.app.renderer;
  const print = renderer.generateTexture.bind(renderer);
  const stamps: Text[] = [];
  const probes: Container[] = [];
  t.mock.method(
    renderer,
    'generateTexture',
    (options: GenerateTextureOptions) => {
      const word = options.target?.children[0];
      if (word instanceof Text && word.text === 'SPROING!') {
        assert.equal(word.visible, true);
        stamps.push(word);
        probes.push(options.target);
        if (stamps.length === 1) throw new Error('Interrupted print');
      }
      return print(options);
    },
  );
  const signal = session.preparing?.signal;
  const load = () =>
    r.prepareLevel('farm', 'buttercup', undefined, 'spring', signal);
  await r.prepareLevel('farm', 'buttercup');
  r.reduced = true;
  await load();
  assert.equal(stamps.length, 0);
  r.reduced = false;
  await assert.rejects(load(), /Interrupted print/);
  const [word] = stamps;
  if (!word) assert.fail('No prepared caption');
  assert.equal(word.visible, false);
  assert.equal(word.text, '');
  assert.equal(word.parent?.parent, r.impactEffects.container);
  await load();
  await load();
  assert.equal(stamps[1], word);
  assert.ok(probes.every((probe) => probe.destroyed));
  assert.equal(word.visible, false);
  r.event({ kind: 'bounce', x: 55, y: 615 });
  assert.equal(word.visible, true);
  assert.equal(word.text, 'SPROING!');
  r.reset();
  r.event({ kind: 'land', x: 57, y: 611 });
  assert.equal(word.text, 'OH, HAY NO.');
  restore();
  assert.equal(word.text, 'OH, HAY NO.');
  assert.equal(stamps.length, 2);
});
