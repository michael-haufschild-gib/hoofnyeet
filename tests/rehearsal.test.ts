import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { waitingCourse } from './support/waiting-course';

function stalled(t: TestContext) {
  const job = waitingCourse(t);
  job.game.startRun('quick');
  return job;
}

void test('the control lesson opens on the launch tap while physics is still pending', async (t) => {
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

void test('repeat players cannot queue an invisible lesson or alter their countdown', async (t) => {
  const { game, gate } = stalled(t);
  game.save.rounds = 1;
  const launch = game.launch();
  game.dismissTutorial();
  assert.equal(game.preparation?.guide, undefined);
  gate.resolve();
  await launch;
  assert.equal(game.tutorial, false);
  assert.equal(game.state.phaseTime, 1.45);
});
