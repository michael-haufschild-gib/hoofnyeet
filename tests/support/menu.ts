import type { TestContext } from 'node:test';
import { studio } from './studio';
import assert from 'node:assert/strict';
import { GameController, type ViewState } from '../../lib/game/controller';
export function menu(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  const win = Object.assign(new EventTarget(), {
    location: { search: '' },
    matchMedia: (media: string) =>
      Object.assign(new EventTarget(), { media, matches: false }),
    localStorage: storage,
  });
  const doc = Object.assign(new EventTarget(), {
    hidden: false,
    createElement: () => new EventTarget(),
  });
  class Observer {
    observe() {}
    disconnect() {}
  }
  let frame: FrameRequestCallback | undefined;
  Object.assign(globalThis, {
    window: win,
    document: doc,
    ResizeObserver: Observer,
    requestAnimationFrame: (next: FrameRequestCallback) => {
      frame = next;
      return 1;
    },
    cancelAnimationFrame: () => {},
  });
  const screens: ViewState[] = [];
  const game = new GameController(document.createElement('canvas'), {
    onView: (view) => screens.push(view),
  });
  const draw = (now: number) => {
    const next = frame;
    if (!next) assert.fail('missing animation request');
    frame = undefined;
    next(now);
  };
  return { game, screens, win, draw };
}

/** A game with observable audio output and no automatic frame pump. */
export async function studioMenu(t: TestContext) {
  const { game } = menu();
  t.after(() => game.dispose());
  const mix = await studio();
  game.audio = mix.audio;
  return { game, ...mix };
}
