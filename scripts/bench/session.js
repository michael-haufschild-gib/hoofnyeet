// The same controller, fixed ticks and storage as a device. Only media and
// browser surfaces are inert. menu installs one set of globals at a time.
import assert from 'node:assert/strict';
import { menu } from '../../tests/support/menu.ts';
import { CrashWorld } from '../../lib/game/crash.ts';
import { relicArt } from '../../lib/game/content.ts';
import { recordPerkEvent } from '../../lib/game/effects/motion/perk-motion.ts';
import { RenderBudget } from '../../lib/game/art/render-budget.ts';
import { advanceFrame } from '../../lib/game/session/frame-loop.ts';

const silent = () => {};
const media = {
  reset: silent,
  event: silent,
  prepareLevel: silent,
  dispose: silent,
};

export function openSession(run) {
  const storage = new Map();
  const { game, screens, win } = menu({
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  });
  // Rapier reads the wall clock through window when one exists.
  win.performance = performance;
  game.run = run;
  game.screen = 'briefing';
  game.physics = CrashWorld;
  game.graphics = {
    ...media,
    ready: true,
    draw: silent,
    budget: new RenderBudget(1, true),
    captureEvent: recordPerkEvent,
    prepareLanding: silent,
    prepareFoot: (id) => (id ? { status: 'ready', id } : { status: 'local' }),
    observeFrame: silent,
    streamCompany: silent,
  };
  game.audio = {
    ...media,
    tick: silent,
    unlock: silent,
    pause: silent,
    prepareComedy: silent,
    prepareFootsteps: silent,
  };
  // Keep only the last view that reached React. At high refresh the pads
  // change less often than the simulation, sometimes only every 66ms.
  let view;
  const latest = () => {
    if (screens.length) view = screens.at(-1);
    screens.length = 0;
    return view;
  };
  return { game, latest };
}

export async function launch(game, world, hz) {
  game.abilityIcons.set(relicArt(game.run.ability), true);
  await game.launch(world);
  assert.equal(game.screen, 'game', game.error || world);
  if (game.tutorial) game.dismissTutorial();
  game.fps = hz;
  game.last = 1000;
  game.lastPublish = 0;
}

// Stop broken states instead of hanging the batch. Simulated seconds include
// the countdown, freezes, the finish animation, and the full rollout.
export function playFrames(game, hz, input) {
  for (let frame = 1; frame <= hz * 90; frame++) {
    input(frame);
    advanceFrame(game, 1000 + (frame * 1000) / hz);
    if (game.state.phase === 'results') return frame / hz;
  }
  const { seed, stage, world } = game.run;
  throw new Error(
    'Unsettled ' + [seed, stage, world, game.state.phase, hz].join('/'),
  );
}
