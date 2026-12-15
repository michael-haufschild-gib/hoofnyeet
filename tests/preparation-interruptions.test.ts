import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { GameSession } from '../lib/game/session/session-view';
import { beginRun } from '../lib/game/session/session-progress';
import { GameRenderer } from '../lib/game/renderer';
import { newRun } from '../lib/game/run';
import {
  launchLevel,
  prepareAbilityIcon,
} from '../lib/game/session/level-preparation';

function briefing(decode = () => Promise.resolve()) {
  const released: string[] = [];
  class Icon {
    src = '';
    decode = decode;
    removeAttribute(name: string) {
      if (name === 'src') released.push(this.src);
    }
  }
  Object.assign(globalThis, {
    document: { hidden: false, createElement: () => new EventTarget() },
    Image: Icon,
  });
  const canvas = document.createElement('canvas');
  const session = new GameSession(canvas, () => {});
  session.run = newRun('quick', 913);
  session.screen = 'briefing';
  const renderer = new GameRenderer(canvas, 1);
  return { session, renderer, released };
}

void test('a timed out HUD decode releases its image and cannot replace a working retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const slow = Promise.withResolvers<void>();
  let decodes = 0;
  const { session, released } = briefing(() =>
    ++decodes === 1 ? slow.promise : Promise.resolve(),
  );
  const loading = prepareAbilityIcon(session, 'spring');
  t.mock.timers.tick(20_000);
  await assert.rejects(loading, /timed out/);
  assert.equal(session.abilityIcons.size, 0);
  assert.equal(released.length, 1);
  await prepareAbilityIcon(session, 'spring');
  const restored = Array.from(session.abilityIcons.values());
  slow.resolve();
  await nextTurn();
  await prepareAbilityIcon(session, 'spring');
  assert.equal(session.abilityIcons.size, 1);
  assert.equal(Array.from(session.abilityIcons.values())[0], restored[0]);
  assert.equal(decodes, 2);
});

void test('failing sound freezes progress and a late arena cannot warm the abandoned course', async (t) => {
  const { session, renderer } = briefing();
  const drawing = Promise.withResolvers<GameRenderer>();
  const engine = Promise.withResolvers<void>();
  const uploads = t.mock.method(renderer, 'prepareLevel', async () => {});
  t.mock.method(session, 'prepareRenderer', () => drawing.promise);
  t.mock.method(session, 'preparePhysics', () => engine.promise);
  t.mock.method(session.audio, 'prepareLevel', async () => {
    throw new Error('Offline');
  });
  await launchLevel(session);
  assert.equal(session.error, 'Offline');
  assert.equal(session.preparation?.failed, true);
  const progress = session.preparation?.progress;
  drawing.resolve(renderer);
  engine.resolve();
  await nextTurn();
  assert.equal(uploads.mock.callCount(), 0);
  assert.equal(session.preparation?.progress, progress);
  assert.equal(session.run?.attempt, 0);
});

void test('leaving the briefing releases pending waits even if physics never answers', async (t) => {
  const icon = Promise.withResolvers<void>();
  const engine = Promise.withResolvers<void>();
  const { session, renderer, released } = briefing(() => icon.promise);
  t.mock.method(session, 'prepareRenderer', async () => renderer);
  t.mock.method(session, 'preparePhysics', () => engine.promise);
  const uploads = t.mock.method(renderer, 'prepareLevel', async () => {});
  const waiting = launchLevel(session);
  session.preparationId++;
  session.preparation = null;
  session.releaseAttempt();
  const outcome = await Promise.race([
    waiting.then(() => 'cancelled'),
    nextTurn('still pending'),
  ]);
  icon.resolve();
  engine.reject(new Error('Late physics failure'));
  await waiting;
  assert.equal(outcome, 'cancelled');
  assert.equal(released.length, 1);
  assert.equal(session.error, '');
  assert.equal(session.abilityIcons.size, 0);
  assert.equal(uploads.mock.callCount(), 0);
  assert.equal(session.run?.attempt, 0);
});

void test('an opaque loader rejection leaves a visible retry and never spends the attempt', async (t) => {
  const { session } = briefing();
  t.mock.method(session, 'prepareRenderer', () => Promise.reject(null));
  t.mock.method(session, 'preparePhysics', async () => {});
  await launchLevel(session);
  assert.equal(session.ready, true);
  assert.equal(session.preparation?.failed, true);
  assert.match(session.error, /try again/i);
  assert.equal(session.screen, 'briefing');
  assert.equal(session.run?.attempt, 0);
});

void test('Quick starts both engine requests before opening sound in the same gesture', async (t) => {
  const { session, renderer } = briefing();
  const steps: string[] = [];
  t.mock.method(session, 'prepareRenderer', async () => {
    steps.push('picture');
    return renderer;
  });
  t.mock.method(session, 'preparePhysics', async () => {
    steps.push('physics');
  });
  t.mock.method(session.audio, 'unlock', async () => {
    steps.push('context');
  });
  t.mock.method(session.audio, 'prepareLevel', async () => {
    steps.push('samples');
  });
  beginRun(session, 'quick', 'classic');
  const launch = launchLevel(session);
  const synchronous = steps.slice();
  session.releaseAttempt();
  await launch;
  assert.deepEqual(synchronous, ['picture', 'physics', 'context', 'samples']);
  assert.equal(session.run?.attempt, 0);
});
