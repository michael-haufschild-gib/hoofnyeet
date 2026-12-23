import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { RenderBudget } from '../../lib/game/art/render-budget';
import { GameController } from '../../lib/game/controller';
import { relicArt } from '../../lib/game/content';
import { CrashWorld, initPhysics } from '../../lib/game/crash';
import { GameRenderer } from '../../lib/game/renderer';
import { newRun } from '../../lib/game/run';
import { advanceFrame } from '../../lib/game/session/frame-loop';
import { type Phase } from '../../lib/game/simulation';
import { readSave } from '../../lib/game/storage';

/** Drive the actual launch, clock, physics and settlement. Keep artwork off
 * the network and round-trip through a fresh local store for each test. */
export async function arena(t: TestContext, run = newRun('tour', 127)) {
  const store = new Map<string, string>();
  const browser = Object.assign(new EventTarget(), {
    location: { search: '' },
    performance,
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
  Object.assign(globalThis, {
    window: browser,
    document: Object.assign(new EventTarget(), {
      hidden: false,
      createElement: () => new EventTarget(),
    }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  await initPhysics();
  const game = new GameController(document.createElement('canvas'), {
    onView() {},
  });
  t.after(() => game.dispose());
  game.run = run;
  game.screen = 'briefing';
  game.save.controlsSeen = true;
  game.save.guide = false;
  game.physics = CrashWorld;
  const renderer = new GameRenderer(game.canvas, 1);
  renderer.ready = true;
  game.graphics = renderer;
  game.abilityIcons.set(relicArt(run.ability), document.createElement('img'));
  t.mock.method(renderer, 'event', () => {});
  const draw = t.mock.method(renderer, 'draw', () => {});
  const prepare = t.mock.method(renderer, 'prepareLevel', async () => {});
  return { game, run, prepare, draw, reload: () => readSave(game.storage) };
}

/** Run the same flight under a chosen refresh profile without a test
 * runner's speed triggering the renderer's emergency fallback. */
export async function motionArena(t: TestContext, phone: boolean) {
  const session = await arena(t, newRun('quick', 15));
  const { game } = session;
  game.renderer.budget = new RenderBudget(1, phone);
  t.mock.method(game.renderer, 'observeFrame', () => false);
  await game.launch();
  return session;
}

/** Let queued physics advance up to the requested live phase. */
export function reach(game: GameController, phase: Phase) {
  for (let i = 0; i < 1200 && game.state.phase !== phase; i++)
    advanceFrame(game, game.last + 1000 / 60);
  assert.equal(game.state.phase, phase, game.error);
}

/** Leap before the first run press. */
export async function miss(game: GameController) {
  await game.launch();
  reach(game, 'runup');
  game.action('secondary');
  reach(game, 'landing');
  assert.equal(game.state.failed, true);
}
