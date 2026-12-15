import type { TestContext } from 'node:test';
import { GameRenderer } from '../../lib/game/renderer';
import { menu } from './menu';

export function waitingCourse(t: TestContext) {
  const { game, win, screens } = menu();
  const graphics = new GameRenderer(game.canvas, 1);
  const gate = Promise.withResolvers<void>();
  graphics.ready = true;
  t.mock.method(graphics, 'reset', () => {});
  t.mock.method(graphics, 'prepareLevel', async () => {});
  game.graphics = graphics;
  t.mock.method(game.abilityIcons, 'has', () => true);
  t.mock.method(game.audio, 'unlock', async () => {});
  t.mock.method(game.audio, 'prepareLevel', async () => {});
  t.mock.method(game, 'preparePhysics', () => gate.promise);
  t.after(() => game.dispose());
  return { game, gate, win, screens };
}
