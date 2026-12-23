import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import {
  GlProgram,
  type Shader,
  SystemRunner,
  Texture,
  TextureSource,
} from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { requiredSprites } from '../lib/game/data/sprite-list';
import { GameSession } from '../lib/game/session/session-view';

function artwork(t: TestContext) {
  const manifest = Object.fromEntries(
    requiredSprites.map((key) => [key, '/art/sprites/' + key + '.webp']),
  );
  let fetched = 0;
  const releases = { read: 0, closed: 0 };
  Object.assign(globalThis, {
    devicePixelRatio: 1,
    document: {
      hidden: false,
      baseURI: 'https://game.invalid/',
      createElement: () =>
        Object.assign(new EventTarget(), {
          getContext: () => null,
          getBoundingClientRect: () => ({ width: 912, height: 518 }),
        }),
      fonts: { load: async () => [] },
    },
    createImageBitmap: async (file: Blob) => {
      // The loader asks once with a tiny AVIF whether it can be decoded.
      const picture = Number(file.type !== 'image/avif');
      releases.read += picture;
      return {
        width: 2048,
        height: 2048,
        close() {
          releases.closed += picture;
        },
      };
    },
  });
  t.mock.method(globalThis, 'fetch', async (src: string) => {
    if (src === '/art/sprites.json') {
      fetched++;
      return Response.json(manifest);
    }
    return new Response('art');
  });
  return { releases, requests: () => fetched };
}

// One complete graph. The skating judges clear the filtered gore, but
// neither the current rider nor the crew's offers should be covered.
export function assertStage(r: GameRenderer) {
  const children = r.app.stage.children;
  assert.deepEqual(children, [
    r.scene,
    r.breakout,
    r.deluge?.road.front,
    r.routineShow.front,
    r.playerMarker.parent,
    r.cast.overlay,
  ]);
  // Seated riders clear the boost cloud and rear stunt props. Buttercup,
  // the stowaway and the leading hand of a trick keep the foreground.
  if (!r.gearShow || !r.riot) assert.fail('Missing flight effects');
  const seat = r.world.getChildIndex(r.cast.parade.wake);
  const pony = r.world.getChildIndex(r.actors);
  assert.ok(r.world.getChildIndex(r.perkEffects.behind) < seat);
  assert.ok(r.world.getChildIndex(r.gearShow.view) < seat);
  assert.ok(seat < pony);
  assert.ok(pony < r.world.getChildIndex(r.gearShow.props.view));
  assert.ok(pony < r.world.getChildIndex(r.riot.air.view));
  // A collapsed building may never bury the surgeon.
  const depth = (name: string) =>
    r.world.children.findIndex(({ label }) => label === name);
  assert.ok(depth('mayhem-front') < depth('stitch-up'));
  assert.ok(depth('stitch-up') < pony);
}

export function theatre(t: TestContext) {
  const files = artwork(t);
  const surface = document.createElement('canvas');
  const session = new GameSession(surface, { onView() {} });
  const r = new GameRenderer(surface, 1);
  session.graphics = r;
  const generated: Texture[] = [];
  let resets = 0;
  let lost = false;
  let bound = false,
    programs = 0;
  let failAt = '';
  const init = t.mock.method(r.app, 'init', async () => {});
  const destroy = t.mock.method(r.app, 'destroy', () => {
    r.app.stage.destroy({ children: true });
    lost = true;
  });
  Object.assign(r.app, {
    renderer: {
      runners: { prerender: new SystemRunner('prerender') },
      screen: { width: 912, height: 518 },
      gl: { isContextLost: () => lost },
      resize() {},
      resetState() {
        resets++;
        bound = false;
      },
      shader: {
        precompile: t.mock.fn(),
        bind(shader: Shader) {
          if (shader.resources.uPortraits) {
            if (failAt === 'warm') throw new Error('Cloud warmup failed');
            if (failAt === 'storm-loss') lost = true;
          }
          if (!shader.resources.paper || bound) return;
          bound = true;
          if (failAt === 'bind') throw new Error('Fold shader link failed');
          programs++;
        },
      },
      prepare: { upload: async () => {} },
      generateTexture() {
        if (failAt === 'lose') lost = true;
        const texture = new Texture({
          source: new TextureSource({ width: 16, height: 16 }),
        });
        generated.push(texture);
        return texture;
      },
    },
  });
  const from = GlProgram.from.bind(GlProgram);
  t.mock.method(GlProgram, 'from', (settings: Parameters<typeof from>[0]) => {
    const source = settings.fragment;
    if (failAt === 'comic' && source.includes('uRayCount'))
      throw new Error('Comic burst failed');
    if (failAt === 'weather' && source.includes('uPortraits'))
      throw new Error('Weather shader setup failed');
    if (failAt === 'sky' && source.includes('uWorld'))
      throw new Error('Sky shader setup failed');
    return from(settings);
  });
  return {
    session,
    r,
    files,
    generated,
    init,
    destroy,
    programs: () => programs,
    fail: (stage: string) => {
      failAt = stage;
    },
    restore: () => {
      lost = false;
      r.restoreGraphics();
    },
    resets: () => resets,
  };
}
