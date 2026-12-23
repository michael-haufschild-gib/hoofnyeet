import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { deriveView } from '../app/screens/derive-view';
import { LiveAnnouncer } from '../app/screens/live-announcer';
import { menu, studioMenu } from './support/menu';
import { jumpTarget, type GameEvent } from '../lib/game/game-state';
import { GameRenderer } from '../lib/game/renderer';
import { studio } from './support/studio';

function movie(t: TestContext) {
  const { game, draw, screens } = menu();
  t.after(() => game.dispose());
  game.graphics = new GameRenderer(game.canvas, 1);
  game.graphics.ready = true;
  t.mock.method(game.graphics, 'draw', () => {});
  const sights: string[] = [];
  t.mock.method(game.graphics, 'event', (e: GameEvent) => {
    sights.push(e.sound ?? e.kind);
  });
  game.frames = [
    { ...game.state, phase: 'runup', time: 3, sceneTime: 3 },
    { ...game.state, phase: 'landing', time: 9, sceneTime: 9 },
  ];
  game.recordedEvents = [
    { kind: 'tap', time: 2.9, x: 4, y: 0 },
    { kind: 'weather', sound: 'foley-flare', time: 3, x: 5, y: 0 },
  ];
  game.state.phase = 'results';
  game.screen = 'results';
  return { game, draw, sights, screens };
}

void test('screen readers get the green jump cue only while the player can act', (t) => {
  const { game, screens } = movie(t);
  const prompt = () => {
    game.publish();
    const view = screens.at(-1);
    if (!view) assert.fail('missing view');
    return renderToStaticMarkup(
      createElement(LiveAnnouncer, { derived: deriveView(view) }),
    );
  };
  const green = game.frames[0];
  if (!green) assert.fail('missing approach');
  green.x = jumpTarget(green).start;
  game.screen = 'game';
  game.state = { ...green };
  assert.match(prompt(), /Jump now/);
  game.pause(true);
  const paused = prompt();
  game.screen = 'results';
  game.state.phase = 'results';
  assert.match(prompt(), /Attempt complete/);
  game.replayIncident();
  assert.deepEqual(
    [paused, prompt()].map((text) => text.includes('Jump now')),
    [false, false],
  );
});

void test('playing from the end reopens with sound while seeking to zero stays silent', (t) => {
  const { game, draw, sights } = movie(t);
  const sounds: string[] = [];
  t.mock.method(game.audio, 'event', (e: GameEvent) => {
    sounds.push(e.sound ?? e.kind);
  });
  game.replayIncident();
  if (!game.playback) assert.fail('missing incident');
  const { timeline } = game.playback;
  draw(100);
  assert.deepEqual(sights.splice(0), ['tap', 'foley-flare']);
  assert.deepEqual(sounds.splice(0), ['foley-flare']);
  game.setReplaySpeed(0.25);
  game.seek(timeline.duration);
  game.pause(false);
  draw(117);
  draw(134);
  assert.equal(game.playback.timeline, timeline);
  assert.equal(game.playback.speed, 0.25);
  assert.deepEqual(sights.splice(0), ['tap', 'foley-flare']);
  assert.deepEqual(sounds.splice(0), ['foley-flare']);
  game.seek(0);
  game.pause(false);
  draw(151);
  assert.deepEqual(sights, ['tap', 'foley-flare']);
  assert.deepEqual(sounds, []);
});

async function nativeReplay(t: TestContext) {
  const movieSet = movie(t);
  const { game } = movieSet;
  const { audio, context } = await studio();
  const flare = { duration: 0.35 };
  const buffers = new Map([
    ['foley-flare', flare],
    ['gallop', { duration: 0.05 }],
  ]);
  Object.assign(audio, { buffers });
  audio.music = false;
  game.audio = audio;
  const pending: (() => void)[] = [];
  Object.assign(context, {
    async suspend() {
      context.state = 'suspended';
    },
    resume: () =>
      new Promise<void>((resolve) => {
        pending.push(() => {
          context.state = 'running';
          resolve();
        });
      }),
  });
  game.replayIncident();
  game.seek(6);
  context.advance(0.015);
  await Promise.resolve();
  assert.equal(context.state, 'suspended');
  game.pause(false);
  const wake = async (index = 0) => {
    const release = pending[index];
    if (!release) assert.fail('missing native resume');
    release();
    await Promise.resolve();
  };
  return { ...movieSet, context, flare, wake };
}

void test('a native resume arriving two paints late preserves both halves of the opening beat', async (t) => {
  const { game, context, draw, sights, wake, flare } = await nativeReplay(t);
  draw(100);
  draw(134);
  assert.equal(game.playback?.time, 0);
  assert.equal(context.starts.length, 0);
  assert.equal(sights.includes('foley-flare'), false);
  await wake();
  draw(151);
  assert.equal(game.playback?.time, 0.75 / 60);
  assert.deepEqual(
    sights.filter((s) => s === 'foley-flare'),
    ['foley-flare'],
  );
  assert.equal(context.starts[0]?.buffer, flare);
  draw(168);
  assert.equal(context.starts.filter((s) => s.buffer === flare).length, 1);
});

void test('an unresponsive native sound device cannot permanently hold or replay a silent opening', async (t) => {
  const { game, context, draw, sights, wake, flare } = await nativeReplay(t);
  draw(100);
  draw(600);
  assert.ok((game.playback?.time ?? 0) > 0);
  assert.equal(sights.filter((s) => s === 'foley-flare').length, 1);
  await wake();
  draw(617);
  assert.equal(
    context.starts.some((s) => s.buffer === flare),
    false,
  );
});

void test('a late audio promise cannot release a later pause and resume gesture', async (t) => {
  const { game, draw, wake } = await nativeReplay(t);
  draw(100);
  game.pause(true);
  game.pause(false);
  await wake(0);
  draw(150);
  assert.equal(game.playback?.time, 0);
  await wake(1);
  draw(167);
  assert.equal(game.playback?.time, 0.75 / 60);
});

void test('a rejected native resume releases the first available frame for silent playback', async (t) => {
  const { game, context, draw } = await nativeReplay(t);
  game.pause(true);
  Object.assign(context, {
    resume: () => Promise.reject(new Error('Playback denied')),
  });
  game.pause(false);
  await Promise.resolve();
  await Promise.resolve();
  draw(100);
  assert.equal(game.playback?.time, 0.75 / 60);
  assert.equal(context.starts.length, 0);
});

void test('a sound device first available on Replay joins at the selected speed', async (t) => {
  const { game, draw } = movie(t);
  const { audio, context } = await studio();
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    value: function TemporaryContext() {
      return context;
    },
  });
  t.after(() => {
    audio.dispose();
    if (saved) Object.defineProperty(globalThis, 'AudioContext', saved);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });
  game.audio.effects = false;
  Object.assign(game.audio, { load: async () => ({ duration: 30 }) });
  game.replayIncident();
  await Promise.resolve();
  draw(100);
  await Promise.resolve();
  assert.equal(context.starts.length, 1);
  assert.equal(context.starts[0]?.offset, 3);
  assert.equal(context.starts[0]?.playbackRate.value, game.playback?.speed);
});

void test('live running resumes immediately even when an earlier replay still awaits native audio', async (t) => {
  const { game, draw, wake } = await nativeReplay(t);
  draw(100);
  game.skipReplay();
  game.screen = 'game';
  game.state.phase = 'runup';
  game.state.paused = true;
  game.pause(false);
  const start = game.state.x;
  draw(117);
  assert.ok(game.state.x > start);
  await wake();
  draw(134);
  assert.equal(game.state.paused, false);
  assert.equal(game.playback, null);
});

void test('a menu-only visit needs no paint or physics even when advancing a restored pit stop', async () => {
  const { game, screens } = menu();
  assert.equal(screens[0]?.ready, true);
  assert.equal(screens[0]?.screen, 'home');
  game.startRun('tour');
  if (!game.run) assert.fail('starting a tour did not create a route');
  assert.equal(game.run.mode, 'tour');
  Object.assign(game.run, { status: 'pitstop', stage: 2, rewardTaken: true });
  game.home();
  await game.resumeRun();
  assert.equal(game.screen, 'pitstop');
  await game.next(true);
  assert.equal(game.screen, 'briefing');
  assert.equal(game.run.stage, 3);
  assert.equal(game.raf, 0);
  assert.equal(game.graphics, undefined);
  assert.equal(game.physics, undefined);
  game.dispose();
});

void test('resuming a saved pit stop opens sound during the original gesture, without preparing graphics', async (t) => {
  const { game } = menu();
  game.startRun('tour');
  if (!game.run) assert.fail('missing tour');
  Object.assign(game.run, { status: 'pitstop', stage: 2, rewardTaken: true });
  game.home();
  const unlock = t.mock.method(game.audio, 'unlock', async () => {});
  await game.resumeRun('daily');
  assert.equal(unlock.mock.callCount(), 0, 'no saved daily');
  const resuming = game.resumeRun();
  assert.equal(unlock.mock.callCount(), 1);
  await resuming;
  assert.equal(game.screen, 'pitstop');
  assert.equal(game.graphics, undefined);
  game.dispose();
});

void test('the page detaches all controls when a cold session closes', () => {
  const { game, win } = menu();
  const event = Object.assign(new Event('keydown'), { code: 'ArrowRight' });
  const down = Object.assign(new Event('keydown'), { code: 'KeyP' });
  game.screen = 'game';
  win.dispatchEvent(down);
  assert.equal(game.state.paused, true);
  game.dispose();
  win.dispatchEvent(event);
  win.dispatchEvent(down);
  assert.equal(game.state.paused, true);
  assert.equal(game.held.size, 0);
});

void test('home releases the last clip while an archive writer can finish reading its own frames', () => {
  const { game } = menu();
  game.screen = 'results';
  const pose = { ...game.state, time: 4 };
  game.frames = [pose];
  game.recordedEvents = [{ kind: 'flap', x: 4, y: 1, time: 4 }];
  game.attemptAppearance = {
    hat: 'helmet',
    ponyId: 'buttercup',
    gentle: false,
    reduced: false,
  };
  const previous = game.frames;
  const events = game.recordedEvents;
  game.home();
  assert.equal(game.frames.length, 0);
  assert.equal(game.recordedEvents.length, 0);
  assert.equal(game.attemptAppearance, undefined);
  assert.equal(previous[0]?.time, 4);
  assert.equal(events[0]?.kind, 'flap');
  game.dispose();
});

void test('an automatic save can borrow a sealed incident while live views remain detached', () => {
  const { game } = menu();
  game.attemptAppearance = {
    hat: 'party',
    ponyId: 'bubblegum',
    reduced: false,
    gentle: true,
  };
  game.frames = [{ ...game.state, phase: 'landing', time: 3, distance: 2.7 }];
  game.recordedEvents = [{ kind: 'flap', x: 0, y: -30, time: 3 }];
  game.state.phase = 'landing';
  const live = game.shareRecording();
  assert.notEqual(live.frames[0], game.frames[0]);
  game.state.phase = 'results';
  const finished = game.shareRecording();
  assert.equal(finished.frames[0], game.frames[0]);
  assert.notEqual(game.recording().frames[0], finished.frames[0]);
  game.home();
  assert.equal(finished.appearance?.ponyId, 'bubblegum');
  assert.equal(finished.frames[0]?.distance, 2.7);
  assert.equal(finished.events[0]?.time, 3);
  game.dispose();
});

void test('Quick play skips the hidden briefing theme, but a real menu starts it', async (t) => {
  const { game, audio, context, tracks } = await studioMenu(t);
  game.startRun('quick');
  assert.equal(tracks.length, 0);
  const loading = audio.prepareLevel('farm', false);
  assert.equal(context.starts.length, 1);
  assert.equal(context.starts[0]?.loop, false);
  await loading;
  assert.equal(tracks.includes('main'), false);
  audio.reset();
  game.home();
  await Promise.resolve();
  assert.equal(tracks.at(-1), 'main');
  assert.equal(context.live().filter((source) => source.loop).length, 1);
});
