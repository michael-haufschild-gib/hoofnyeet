import type { TestContext } from 'node:test';
import { readSave } from '../../lib/game/storage';
import { menu } from './menu';

// Both controllers read the same bytes. Tests control delivery of the storage
// event to cover background tabs which the browser has frozen.
export function pair(t: TestContext) {
  const data = new Map<string, string>();
  const store = {
    readable: true,
    getItem(key: string) {
      if (!store.readable) throw Error('Sharing temporarily unavailable');
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    clear() {
      data.clear();
    },
  };
  const tab = () => {
    const session = menu(store);
    t.after(() => session.game.dispose());
    return session;
  };
  const first = tab().game;
  return { first, tab, store, reload: () => readSave(store) };
}
