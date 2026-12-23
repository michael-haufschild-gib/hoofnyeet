import type { TestContext } from 'node:test';
import type { Texture } from 'pixi.js';
import { BigFinish } from '../../lib/game/crew/stomp';
import { withMediumPrecision } from './medium-precision';

/** A finale whose liquid can ask a browser for its shader precision. */
export function bigFinish(t: TestContext, bank: Record<string, Texture>) {
  const finish = new BigFinish(bank);
  const draw = finish.draw.bind(finish);
  t.mock.method(finish, 'draw', (...pose: Parameters<typeof draw>) =>
    withMediumPrecision(() => draw(...pose)),
  );
  return finish;
}
