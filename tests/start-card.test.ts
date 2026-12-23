import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { act, stepGame } from '../lib/game/simulation';
import { gallop } from '../lib/game/session/gallop';
import { waitingCourse } from './support/waiting-course';

function stalled(t: TestContext) {
  const job = waitingCourse(t);
  job.game.startRun('quick');
  return job;
}

void test('the start card opens on the launch tap while physics is still pending', async (t) => {
  const { game, gate, screens } = stalled(t);
  const launch = game.launch();
  const frame = screens.at(-1);
  assert.equal(frame?.preparation?.guide, 'reading');
  assert.equal(game.run?.attempt, 0);
  assert.equal(game.save.controlsSeen, false);
  game.action('primary');
  gate.resolve();
  await launch;
  assert.equal(game.run?.attempt, 1);
  assert.equal(game.tutorial, true);
  assert.equal(game.state.paused, true);
  assert.equal(game.state.phaseTime, 0);
  game.dismissTutorial();
  assert.equal(game.state.paused, false);
  assert.equal(game.save.controlsSeen, true);
});

void test('early Play belongs to the current loading job only', async (t) => {
  for (const variant of ['current', 'blur', 'back', 'failure']) {
    const { game, gate, win, screens } = stalled(t);
    const launch = game.launch();
    const view = screens.at(-1);
    game.dismissTutorial();
    assert.equal(game.preparation?.guide, 'queued');
    assert.equal(view?.preparation?.guide, 'reading');
    assert.equal(game.save.controlsSeen, false);
    assert.equal(game.run?.attempt, 0);
    if (variant === 'blur') win.dispatchEvent(new Event('blur'));
    if (variant === 'back') game.home();
    if (variant === 'failure')
      gate.reject(new Error('A temporary gap in the sky.'));
    else gate.resolve();
    await launch;
    const lost = variant === 'failure' || variant === 'back';
    assert.equal(game.run?.attempt, lost ? 0 : 1);
    assert.equal(game.save.controlsSeen, !lost);
    assert.equal(game.state.firstRun, lost ? undefined : 'waiting');
    assert.equal(game.tutorial, false);
    if (lost) {
      assert.notEqual(game.screen, 'game');
      if (variant === 'back') game.startRun('quick');
      t.mock.method(game, 'preparePhysics', async () => {});
      await game.launch();
      assert.equal(game.tutorial, true);
      assert.equal(game.state.paused, true);
    } else {
      assert.equal(game.state.phase, 'countdown');
      assert.equal(game.state.phaseTime, 0);
      assert.equal(game.state.paused, variant === 'blur');
    }
  }
});

void test('every fresh run explains RUN and JUMP, but another go at the same one does not', async (t) => {
  const { game, gate } = stalled(t);
  Object.assign(game.save, { rounds: 9, controlsSeen: true });
  gate.resolve();
  const opened = async () => {
    await game.launch();
    const shown = game.tutorial;
    game.dismissTutorial();
    return shown;
  };
  assert.equal(await opened(), true, 'quick play from the title');
  assert.equal(await opened(), false, 'the same try once more');
  game.screen = 'results';
  game.startRun('quick');
  assert.equal(await opened(), false, 'a rematch from the results');
  game.home();
  game.startRun('quick');
  assert.equal(await opened(), true, 'quick play from the title again');
  for (const mode of ['tour', 'daily'] as const) {
    game.home();
    game.startRun(mode);
    assert.equal(game.run?.mode, mode);
    assert.equal(await opened(), true, 'a new ' + mode);
  }
});

void test('RUN on the start card begins the run with the horse already going', async (t) => {
  const { game, gate, win } = stalled(t);
  gate.resolve();
  await game.launch();
  assert.equal(game.tutorial, true);
  const press = (code: string) => {
    win.dispatchEvent(Object.assign(new Event('keydown'), { code, key: code }));
  };
  press('ArrowLeft');
  assert.equal(game.tutorial, true);
  assert.equal(game.held.size, 0);
  press('ArrowRight');
  assert.equal(game.tutorial, false);
  assert.equal(game.state.paused, false);
  assert.deepEqual([...game.held], ['ArrowRight']);
});

void test('without the start card a player cannot queue an invisible one or alter the countdown', async (t) => {
  const { game, gate } = stalled(t);
  Object.assign(game.save, { guide: false, rounds: 1 });
  const launch = game.launch();
  game.dismissTutorial();
  assert.equal(game.preparation?.guide, undefined);
  gate.resolve();
  await launch;
  assert.equal(game.tutorial, false);
  assert.equal(game.state.phaseTime, 1.45);
});

void test('a returning Tour or Daily player can read the opening without losing a try', async (t) => {
  for (const mode of ['tour', 'daily'] as const) {
    const { game, gate } = waitingCourse(t);
    game.save.rounds = 3;
    game.save.controlsSeen = true;
    game.save.guide = false;
    game.startRun(mode);
    const run = game.run;
    if (!run) assert.fail('Missing run');
    const launch = game.launch(run.world);
    gate.resolve();
    await launch;
    const s = game.state;
    assert.equal(s.phaseTime, 1.45);
    if (mode === 'daily') act(s, 'primary');
    const x = s.x;
    for (let i = 0; i < (mode === 'tour' ? 1800 : 136); i++) {
      gallop(game);
      stepGame(s);
    }
    assert.equal(s.phase, 'runup');
    assert.equal(s.failed, false);
    if (mode === 'tour') {
      assert.equal(s.x, x);
      assert.equal(s.taps, 0);
      act(s, 'primary');
      stepGame(s);
    }
    assert.ok(s.x > x);
    assert.equal(s.taps, 1);
    assert.equal(s.firstRun, undefined);
  }
});
