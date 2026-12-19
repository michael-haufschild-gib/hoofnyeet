import assert from 'node:assert/strict';
import test from 'node:test';
import { type Renderer } from 'pixi.js';
import { withMediumPrecision } from './support/medium-precision';
import { KITS } from '../lib/game/catalogue/kits';
import { WORLDS, type WorldId } from '../lib/game/content';
import { TextureUploads } from '../lib/game/renderer/texture-uploads';
import { WorldAtmosphere } from '../lib/game/effects/shaders/world-atmosphere';

function sky() {
  return withMediumPrecision(() => {
    return new WorldAtmosphere();
  });
}

const tour = Object.keys(KITS) as WorldId[];

void test('eighteen skies keep their replay slots and compile one program per circuit', (t) => {
  const atmosphere = sky();
  t.after(() => atmosphere.dispose());
  const first = atmosphere.view.shader!;
  const stages = new Set();
  for (const [slot, { id }] of WORLDS.entries()) {
    atmosphere.update(id, 12.25, 1440, 682, 2100, false, 1);
    const shader = atmosphere.view.shader!;
    const u = shader.resources.weather.uniforms;
    assert.equal(u.uWorld, slot, id);
    assert.equal(shader === first, slot < 6, id);
    stages.add(shader.glProgram);
    if (slot < 6) {
      assert.equal(u.uTime, 12.25, id);
      assert.equal(u.uDrift, 0.5, id);
    } else {
      assert.equal(u.uField[2], 12.25 / 64, id);
      assert.equal(u.uField[3], 0.5, id);
    }
    assert.equal(stages.size, Math.floor(slot / 6) + 1, id);
  }
  assert.equal(stages.size, 3);
});

void test('the third tour registers its moving landmarks against the live print, even after a seek', (t) => {
  const atmosphere = sky();
  t.after(() => atmosphere.dispose());
  const view = atmosphere.view;
  const start = { x: -280, y: -42, width: 990, height: 660 };
  const away = { ...start, x: -490, y: -27 };
  const frame = (print: typeof start) => {
    atmosphere.update('radio', 2.5, 320, 410, 0, false, 1, print);
    const u = view.shader!.resources.weather.uniforms;
    return u.uPrint;
  };
  const marks = frame(start);
  assert.ok(marks instanceof Float32Array);
  assert.deepEqual(Array.from(marks), [-280, -42, 990, 660]);
  assert.equal(frame(away), marks);
  assert.deepEqual(Array.from(marks), [-490, -27, 990, 660]);
  atmosphere.update('reef', 7, 320, 410, 0, false, 1);
  assert.equal(view.shader!.resources.weather.uniforms.uPrint, undefined);
  assert.equal(frame(start), marks);
  assert.deepEqual(Array.from(marks), [-280, -42, 990, 660]);
  atmosphere.update('glue', 2.5, 667, 228, 0, false, 1);
  assert.deepEqual(Array.from(marks), [0, 0, 667, 228]);
});

void test('reduced tour weather holds still through camera travel and never revives the low battery layer', (t) => {
  const atmosphere = sky();
  t.after(() => atmosphere.dispose());
  const view = atmosphere.view;
  const current = () => JSON.stringify(view.shader!.resources.weather.uniforms);
  for (const id of tour) {
    atmosphere.update(id, 7.5, 360, 488, 3640, true, 1);
    const still = current();
    atmosphere.update(id, 45.75, 360, 488, 38320, true, 1);
    assert.equal(
      current(),
      still,
      id + ' moves on a reduced-motion camera pan',
    );
    atmosphere.update(id, 7.5, 360, 488, 3640, false, 0.55);
    assert.equal(view.visible, true);
    assert.ok(view.alpha < 1);
    atmosphere.update(id, 7.5, 360, 488, 3640, false, 0.35);
    assert.equal(view.visible, false, id);
    assert.deepEqual([view.scale.x, view.scale.y], [360, 488]);
  }
});

void test('one small static WebGL1 batch serves both touring casts and both sets of buffers are reclaimed', () => {
  const atmosphere = sky();
  const mesh = atmosphere.view;
  const old = mesh.geometry;
  const original = old.buffers.slice();
  atmosphere.update('reef', 0, 568, 202, 0, false, 0.35);
  assert.equal(
    mesh.geometry,
    old,
    'A hidden sky should keep its original quad',
  );
  atmosphere.update('reef', 0, 568, 202, 0, false, 1);
  const batch = mesh.geometry;
  const buffers = batch.buffers.slice();
  try {
    assert.notEqual(batch, old);
    const indices = batch.indexBuffer.data;
    assert.ok(indices instanceof Uint16Array);
    assert.ok(Math.max(...indices) < batch.positions.length / 2);
    const size =
      batch.positions.byteLength + batch.uvs.byteLength + indices.byteLength;
    assert.ok(size < 4096, 'Tour sky allocated ' + size + ' bytes');
    const fields = new Set();
    const positions = batch.positions.slice();
    const uvs = batch.uvs.slice();
    for (const id of tour) {
      atmosphere.update(id, 6, 390, 695, 9000, false, 1);
      assert.equal(mesh.geometry, batch);
      const u = mesh.shader!.resources.weather.uniforms;
      const field = u.uField;
      assert.ok(field instanceof Float32Array);
      fields.add(field);
      assert.equal(
        u.uDetail,
        0.55,
        'Mediump-only devices should cap the flock',
      );
      assert.equal(field[2], 6 / 64);
      atmosphere.update(id, 70, 390, 695, 9000, false, 1);
      assert.equal(u.uField, field);
      assert.equal(field[2], 6 / 64);
      atmosphere.update('afterlife', 2, 360, 508, 7100, false, 1);
      assert.equal(
        mesh.shader!.resources.weather.uniforms.uDetail,
        1,
        'The first circuit keeps its original detail',
      );
      assert.equal(mesh.geometry, old);
    }
    assert.equal(fields.size, 2);
    assert.deepEqual(batch.positions, positions);
    assert.deepEqual(batch.uvs, uvs);
    assert.deepEqual(old.indexBuffer.data, new Uint16Array([0, 1, 2, 0, 2, 3]));
  } finally {
    atmosphere.dispose();
  }
  assert.ok(original.every((b) => b.destroyed));
  assert.ok(buffers.every((b) => b.destroyed));
});

void test('course preparation warms only its own circuit and leaves the playing sky alone until the switch', (t) => {
  const atmosphere = sky();
  t.after(() => atmosphere.dispose());
  let calls = 0;
  const renderer = {
    generateTexture() {
      return {
        destroy() {
          calls++;
        },
      };
    },
  } as unknown as Renderer;
  const view = atmosphere.view;
  const draw = (id: WorldId, time: number) => {
    atmosphere.update(id, time, 807, 319, 40300, false, 1);
    atmosphere.prepare(renderer);
    return JSON.stringify(view.shader!.resources.weather.uniforms);
  };
  const original = draw('moon', 1.5);
  const first = view.shader;
  atmosphere.prepare(renderer, 'clock');
  assert.equal(calls, 2);
  assert.equal(view.shader, first);
  atmosphere.prepare(renderer, 'radio');
  assert.equal(calls, 3);
  assert.equal(view.shader, first);
  assert.equal(
    JSON.stringify(view.shader!.resources.weather.uniforms),
    original,
  );
  const start = draw('clock', 9.5);
  const third = draw('glue', 9.5);
  for (const { id } of WORLDS) draw(id, 13);
  assert.equal(draw('clock', 9.5), start);
  assert.equal(calls, 3);
  atmosphere.restoreGraphics();
  assert.equal(draw('clock', 9.5), start);
  assert.equal(calls, 4);
  assert.equal(draw('moon', 1.5), original);
  assert.equal(calls, 5);
  assert.equal(draw('glue', 9.5), third);
  assert.equal(calls, 6);
});

void test('warming a new sky never touches the current picture and a failed display submission can retry', (t) => {
  const atmosphere = sky();
  t.after(() => atmosphere.dispose());
  const active = atmosphere.view;
  const original = active.shader;
  const seen: { destroyed: boolean }[] = [];
  let flushes = 0;
  const renderer = {
    gl: {
      flush() {
        flushes++;
      },
    },
    render({
      container,
      clear,
    }: {
      container: NonNullable<typeof active.parent>;
      clear: boolean;
    }) {
      assert.equal(clear, false);
      assert.equal(container.children.length, 1);
      const probe = container.children[0];
      assert.ok(probe && probe !== active);
      assert.ok(
        probe.x + 2 * probe.scale.x < 0 && probe.y + 2 * probe.scale.y < 0,
      );
      seen.push(probe);
      if (seen.length === 1) throw Error('Display unavailable');
    },
  } as unknown as Renderer;
  assert.equal(atmosphere.primeDisplay(renderer, 'farm'), false);
  assert.throws(
    () => atmosphere.primeDisplay(renderer, 'reef'),
    /Display unavailable/,
  );
  assert.equal(atmosphere.primeDisplay(renderer, 'reef'), true);
  assert.equal(atmosphere.primeDisplay(renderer, 'clock'), false);
  assert.equal(atmosphere.primeDisplay(renderer, 'uranus'), true);
  assert.equal(atmosphere.primeDisplay(renderer, 'vault'), false);
  assert.equal(active.shader, original);
  atmosphere.restoreGraphics();
  assert.equal(atmosphere.primeDisplay(renderer, 'opera'), true);
  assert.equal(atmosphere.primeDisplay(renderer, 'radio'), true);
  assert.equal(flushes, 4);
  assert.equal(seen.length, 5);
  assert.ok(seen.every((probe) => probe.destroyed));
});

void test('a later display pipeline gets the same interruptible startup check exactly once', async (t) => {
  const queue = new TextureUploads();
  t.after(() => queue.dispose());
  let submitted = 0,
    checked = 0,
    freed = 0;
  const gl = {
    fenceSync() {
      return ++submitted;
    },
    flush() {},
    isContextLost() {
      return false;
    },
    clientWaitSync(_fence: number, mask: number, timeout: number) {
      checked++;
      assert.equal(mask, 0);
      assert.equal(timeout, 0);
      return 1;
    },
    deleteSync() {
      freed++;
    },
    TIMEOUT_EXPIRED: 2,
  };
  const renderer = { gl } as unknown as Renderer;
  await queue.settle(renderer);
  await queue.settle(renderer);
  assert.deepEqual([submitted, checked, freed], [1, 1, 1]);
  await queue.settle(renderer, undefined, true);
  await queue.settle(renderer);
  assert.deepEqual([submitted, checked, freed], [2, 2, 2]);
  const stop = new AbortController();
  const pending = queue.settle(renderer, stop.signal, true);
  stop.abort();
  await pending;
  assert.deepEqual([submitted, checked, freed], [3, 2, 3]);
});
