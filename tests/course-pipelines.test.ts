import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Container, Mesh, type GenerateTextureOptions } from 'pixi.js';
import { theatre } from './renderer-theatre';

// Count shader inputs at submission, before each temporary quad disappears.
function course(t: TestContext) {
  const stage = theatre(t);
  const { r } = stage;
  t.after(() => r.dispose());
  const renderer = r.app.renderer;
  const submit = renderer.generateTexture.bind(renderer);
  const passes: string[] = [];
  let failing: string | undefined;
  function failNext(key: string) {
    failing = key;
  }
  function submitProgram(resources: object) {
    if (failing && Object.hasOwn(resources, failing)) {
      const key = failing;
      failing = undefined;
      throw new Error('GPU quit on ' + key);
    }
    passes.push(...Object.getOwnPropertyNames(resources));
  }
  function record(node: Container) {
    if (node instanceof Mesh && node.shader)
      submitProgram(node.shader.resources);
    for (const filter of node.filters ?? []) submitProgram(filter.resources);
    for (const child of node.children) record(child);
  }
  t.mock.method(
    renderer,
    'generateTexture',
    (opts: GenerateTextureOptions | Container) => {
      record(opts instanceof Container ? opts : opts.target);
      return submit(opts);
    },
  );
  const count = (key: string) => passes.filter((p) => p === key).length;
  return { ...stage, count, failNext };
}

void test('a reduced picture still warms the visible sausage, without any crash lights', async (t) => {
  const { r, restore, count } = course(t);
  await r.load();
  const prepare = () => r.prepareLevel('farm', 'buttercup');
  const check = (sausages: number, lights: number) => {
    assert.equal(count('lunch'), sausages);
    assert.equal(count('pigment'), lights);
  };
  r.reduced = true;
  r.gentle = true;
  await prepare();
  check(0, 0);
  r.gentle = false;
  await prepare();
  await prepare();
  check(1, 0);
  restore();
  await prepare();
  check(2, 0);
  r.reduced = false;
  await prepare();
  check(2, 14);
  restore();
  r.gentle = true;
  await prepare();
  check(2, 28);
});

const programs = ['burst', 'portal', 'lens', 'combustion', 'flame', 'weather'];

function launch(t: TestContext) {
  const stage = course(t);
  const { r, session, count } = stage;
  const renderer = r.app.renderer;
  if (!('gl' in renderer)) assert.fail('Expected WebGL');
  Object.assign(renderer, { render() {} });
  Object.assign(renderer.gl, { flush() {} });
  const signal = new AbortController();
  session.preparation = { world: 'farm', progress: 0, failed: false };
  session.preparing = signal;
  const counts = () => programs.map(count);
  const kit = { ability: 'ghost', equipment: ['rocket'] } as const;
  const assemble = () => session.prepareRenderer(kit);
  const ready = () =>
    r.prepareLevel(
      'farm',
      'buttercup',
      undefined,
      kit.ability,
      signal.signal,
      undefined,
      kit.equipment,
    );
  return { ...stage, counts, assemble, ready };
}

void test('one offscreen pass per live effect per context, including the first cold launch', async (t) => {
  const { assemble, ready, counts, restore } = launch(t);
  await assemble();
  assert.deepEqual(
    counts(),
    programs.map(() => 1),
  );
  await ready();
  assert.deepEqual(
    counts(),
    programs.map(() => 1),
  );
  restore();
  await ready();
  assert.deepEqual(
    counts(),
    programs.map(() => 2),
  );
});

void test('a wardrobe scene can book all six effect pipelines later', async (t) => {
  const { r, ready, counts } = launch(t);
  await r.load();
  assert.deepEqual(
    counts(),
    programs.map(() => 0),
  );
  await ready();
  assert.deepEqual(
    counts(),
    programs.map(() => 1),
  );
});

void test('failed effect compilation drops the unfinished graph before retrying', async (t) => {
  const { r, count, assemble, ready, init, failNext } = launch(t);
  failNext('lens');
  await assert.rejects(assemble(), /GPU quit on lens/);
  assert.equal(r.ready, false);
  assert.equal(count('lens'), 0);
  await assemble();
  await ready();
  assert.equal(count('lens'), 1);
  assert.equal(init.mock.callCount(), 1);
});

void test('leave unbooked portal and exhaust cold through restoration and warm them on their own debuts', async (t) => {
  const { r, session, counts, restore, ready } = launch(t);
  const kit = { ability: 'spring', equipment: [] } as const;
  const first = () =>
    r.prepareLevel(
      'farm',
      'buttercup',
      undefined,
      kit.ability,
      undefined,
      undefined,
      kit.equipment,
    );
  await session.prepareRenderer(kit);
  assert.deepEqual(counts(), [1, 0, 1, 1, 0, 1]);
  await first();
  assert.deepEqual(counts(), [1, 0, 1, 1, 0, 1]);
  restore();
  await first();
  assert.deepEqual(counts(), [2, 0, 2, 2, 0, 2]);
  await r.prepareLevel(
    'farm',
    'buttercup',
    undefined,
    'blackhole',
    undefined,
    undefined,
    [],
  );
  assert.deepEqual(counts(), [2, 1, 2, 2, 0, 2]);
  await ready();
  assert.deepEqual(counts(), [2, 1, 2, 2, 1, 2]);
  await first();
  await ready();
  assert.deepEqual(counts(), [2, 1, 2, 2, 1, 2]);
});

void test('a late portal failure can retry without rewarming the rest of the arena', async (t) => {
  const { r, session, counts, ready, failNext } = launch(t);
  await session.prepareRenderer({ ability: 'spring', equipment: [] });
  failNext('portal');
  await assert.rejects(ready(), /GPU quit on portal/);
  assert.equal(r.ready, true);
  await ready();
  assert.deepEqual(counts(), [1, 1, 1, 1, 1, 1]);
});
