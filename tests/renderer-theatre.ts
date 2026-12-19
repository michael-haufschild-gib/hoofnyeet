import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { Filter, Shader, Texture, TextureSource } from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { requiredSprites } from '../lib/game/renderer/atlas';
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
    createImageBitmap: async () => {
      releases.read++;
      return {
        width: 2048,
        height: 2048,
        close() {
          releases.closed++;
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
  assert.equal(children.length, 5);
  assert.equal(children[0], r.scene);
  assert.equal(children[1], r.breakout);
  assert.equal(children[2], r.routineShow.front);
  assert.equal(children[3], r.playerMarker.parent);
  assert.equal(children[4], r.cast.overlay);
}

export function theatre(t: TestContext) {
  const files = artwork(t);
  const surface = document.createElement('canvas');
  const session = new GameSession(surface, () => {});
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
      screen: { width: 912, height: 518 },
      gl: { isContextLost: () => lost },
      resize() {},
      resetState() {
        resets++;
        bound = false;
      },
      shader: {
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
  const filter = Filter.from.bind(Filter);
  t.mock.method(Filter, 'from', (settings: Parameters<typeof filter>[0]) => {
    if (failAt === 'comic' && settings.gl?.fragment.includes('uRayCount'))
      throw new Error('Comic burst failed');
    return filter(settings);
  });
  const from = Shader.from.bind(Shader);
  t.mock.method(Shader, 'from', (settings: Parameters<typeof from>[0]) => {
    const source = settings.gl?.fragment ?? '';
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
