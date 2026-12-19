import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { GameSession } from '../lib/game/session/session-view';
import { loadStep } from '../lib/game/load-step';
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
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
  });
  const canvas = document.createElement('canvas');
  const session = new GameSession(canvas, { onView() {} });
  session.run = newRun('quick', 913);
  session.screen = 'briefing';
  const renderer = new GameRenderer(canvas, 1);
  return { session, renderer, released };
}

void test('only a delivered arena module extends a sibling, and a late module keeps its own window', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { session } = briefing();
  const chunks = session.arenaCode;
  const first = Promise.withResolvers<number>();
  const blocked = () => Promise.withResolvers<number>().promise;
  const signals: AbortSignal[] = [];
  const wait = (signal: AbortSignal) => {
    signals.push(signal);
    return blocked();
  };
  const controls = loadStep('Controls', () => first.promise, undefined, chunks);
  const code = assert.rejects(
    loadStep('Arena', wait, undefined, chunks),
    /Arena timed out/,
  );
  const solo = assert.rejects(loadStep('Icon', wait), /Icon timed out/);
  t.mock.timers.tick(7_000);
  first.resolve(42);
  assert.equal(await controls, 42);
  t.mock.timers.tick(13_000);
  await solo;
  assert.deepEqual(
    signals.map((s) => s.aborted),
    [false, true],
  );
  const late = assert.rejects(
    loadStep('Physics', wait, undefined, chunks),
    /Physics timed out/,
  );
  const cancel = new AbortController();
  const abandoned = assert.rejects(
    loadStep('Other', blocked, cancel.signal, chunks),
    /interrupted/,
  );
  cancel.abort();
  await abandoned;
  await assert.rejects(
    loadStep(
      'Failed',
      async () => {
        throw new Error('offline');
      },
      undefined,
      chunks,
    ),
    /offline/,
  );
  t.mock.timers.tick(6_999);
  assert.equal(signals[0]?.aborted, false);
  t.mock.timers.tick(1);
  await code;
  assert.equal(signals[0]?.aborted, true);
  t.mock.timers.tick(12_999);
  assert.equal(signals[2]?.aborted, false);
  t.mock.timers.tick(1);
  await late;
});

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

void test('a Tour launch books its active ability and passives before control returns', async (t) => {
  const { session } = briefing();
  const run = (session.run = newRun('tour', 913));
  run.passives = ['beans', 'piano'];
  run.ability = 'dynamite';
  const sound: typeof session.audio.prepareLevel = async () => {
    throw new Error('Hold for sound');
  };
  const queue = t.mock.method(session.audio, 'prepareLevel', sound);
  t.mock.method(
    session,
    'prepareRenderer',
    () => Promise.withResolvers<GameRenderer>().promise,
  );
  t.mock.method(session, 'preparePhysics', async () => {});
  await launchLevel(session, 'farm');
  assert.deepEqual(queue.mock.calls[0]?.arguments[5], {
    mode: 'tour',
    equipment: ['beans', 'piano', 'dynamite'],
  });
  assert.equal(run.attempt, 0);
});

void test('a flurry of course files publishes just the latest percentage per paint and Back cancels it', async (t) => {
  const { session } = briefing();
  const view = t.mock.method(session.host, 'onView');
  const frames = t.mock.method(globalThis, 'requestAnimationFrame');
  const cancel = t.mock.method(globalThis, 'cancelAnimationFrame');
  const arena = Promise.withResolvers<GameRenderer>();
  const engine = Promise.withResolvers<void>();
  t.mock.method(session, 'prepareRenderer', () => arena.promise);
  t.mock.method(session, 'preparePhysics', () => engine.promise);
  const sound: typeof session.audio.prepareLevel = async () => {};
  const queue = t.mock.method(session.audio, 'prepareLevel', sound);
  const waiting = launchLevel(session);
  await nextTurn();
  const advance = queue.mock.calls[0]?.arguments[2];
  if (!advance) assert.fail('Missing audio queue');
  for (let i = 1; i <= 64; i++) advance(i / 100);
  assert.equal(view.mock.callCount(), 1);
  assert.equal(frames.mock.callCount(), 1);
  frames.mock.calls[0]?.arguments[0]?.(17);
  assert.equal(view.mock.callCount(), 2);
  const latest = view.mock.calls[1]?.arguments[0].preparation?.progress;
  assert.ok(latest && Math.abs(latest - (0.04 + 0.38 * 0.64)) < 0.0001);
  advance(0.641);
  assert.equal(frames.mock.callCount(), 1);
  advance(1);
  assert.equal(frames.mock.callCount(), 2);
  session.preparationId++;
  session.releaseAttempt();
  await waiting;
  assert.equal(cancel.mock.calls.at(-1)?.arguments[0], 0);
  frames.mock.calls[1]?.arguments[0]?.(33);
  assert.equal(view.mock.callCount(), 2);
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

void test('a ready picture cannot spend an attempt if the controls fail to load', async (t) => {
  const controls = Promise.withResolvers<void>();
  const { session, renderer } = briefing();
  session.host.prepareField = (code) => {
    assert.equal(code, session.arenaCode);
    return controls.promise;
  };
  t.mock.method(session, 'prepareRenderer', async () => renderer);
  t.mock.method(session, 'preparePhysics', async () => {});
  t.mock.method(renderer, 'prepareLevel', async () => {});
  t.mock.method(session.audio, 'prepareLevel', async () => {});
  const waiting = launchLevel(session);
  await nextTurn();
  assert.equal(session.run?.attempt, 0);
  assert.equal(session.screen, 'briefing');
  controls.reject(new Error('Course controls unavailable'));
  await waiting;
  assert.equal(session.preparation?.failed, true);
  assert.match(session.error, /controls unavailable/);
  assert.equal(session.run?.attempt, 0);
});

void test('Quick starts both engine requests before opening sound in the same gesture', async (t) => {
  const { session, renderer } = briefing();
  const steps: string[] = [];
  session.host.prepareField = async () => {
    steps.push('controls');
  };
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
  assert.deepEqual(synchronous, [
    'picture',
    'physics',
    'controls',
    'context',
    'samples',
  ]);
  assert.equal(session.run?.attempt, 0);
});
