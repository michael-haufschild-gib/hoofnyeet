import assert from 'node:assert/strict';
import test from 'node:test';
import { GUT_PINS } from '../lib/game/catalogue/encores/offal';
import { initPhysics } from '../lib/game/crash';
import { checkBaggage } from '../lib/game/crash/comedy/baggage';
import { PROGRAMME } from '../lib/game/crash/comedy/director';
import { STEP } from '../lib/game/simulation';
import { matinee } from './support/act';

// Run the real cues with contact timing under test control. Fill the stage
// *after* the act starts so its own next throw retires the performer.
function exchange(
  scene: ReturnType<typeof matinee>,
  from: string,
  to: string,
  ready = 0,
) {
  const { a, stage, actors, actor } = scene;
  const tick = () => {
    stage.elapsed += STEP;
    a.calls.tick(stage.elapsed, STEP);
  };
  while (stage.elapsed < ready || !actor(from)) {
    assert.ok(stage.elapsed < 2.5, 'missing entrance for ' + from);
    tick();
  }
  const cast = actors().filter((p) => p.body !== stage.focus);
  const same = cast.filter((p) => p.part === from);
  const player =
    same.find((p) => a.calls.armed(p)) ?? same[0] ?? assert.fail(from);
  // Displace any older props with ordinary spawns, in actual FIFO order.
  const crowd = 80 - stage.pieces.size + cast.indexOf(player);
  for (let i = 1; i <= crowd; i++) stage.spawn('hay', -150 * i, -50, 83, 70);
  assert.ok(a.alive(player));
  assert.equal(stage.pieces.size, 80);
  assert.ok(!actor(to));
  a.calls.touch(player);
  for (let i = 0; i < 1 / STEP && !actor(to); i++) tick();
  assert.ok(!a.alive(player), 'expected ' + to + ' to displace ' + from);
  assert.equal(stage.pieces.size, 80);
  assert.equal(stage.world.impulseJoints.len(), 0);
  stage.world.step();
  return actor(to);
}

const acts = [
  ['custard alibi', 'pieClown', 'cake'],
  ['a disarming handshake', 'agreement', 'tricep'],
  ['he only felt a little prick', 'toothFairyBones', 'tooth'],
  ['short bark and sides', 'poodle', 'panicWool'],
  ['pull the plug', 'bathtub', 'quack'],
  ['over very easy', 'breakfastPan', 'hotcakes'],
  ['the great grater', 'cheddar', 'sheep'],
  ['a very big dill', 'sourTrio', 'topHat'],
  ['one fork too many', 'banquetFork', 'kidney'],
  ['a change of mind', 'brain', 'panicEgg'],
  ['air on the g string', 'tuba', 'donut'],
  ['biceps on loan', 'tricep', 'skeletal-front-leg-straight'],
  ['tap and go', 'sneaker', 'bone'],
  // Wait for the first three notes so the final chord evicts the pianist.
  ['enamel étude', 'pianist', 'jaws', 0.33],
  ['short back and insides', 'cleanBones', 'ribbon'],
  ['an ace up his sleeve', 'cardShark', 'tricep'],
] as const;

void test('a prop can evict its own performer without losing the payoff', async () => {
  await initPhysics();
  for (const [name, from, to, ready] of acts) {
    const scene = matinee(3, 11);
    try {
      const bit = PROGRAMME.find((b) => b.name === name) ?? assert.fail(name);
      bit.play(scene.a);
      if (name === 'a change of mind')
        scene.a.calls.touch(scene.actor('brainJar'));
      const payoff = exchange(scene, from, to, ready);
      assert.equal(payoff?.body.isValid(), true, name);
    } finally {
      scene.dispose();
    }
  }
});

void test('the sick bag can lose its seat to breakfast', async (t) => {
  await initPhysics();
  const scene = matinee(3, 11);
  t.after(scene.dispose);
  checkBaggage(scene.a, 3, {
    guest: 'captain',
    at: 0,
    twitch: 0,
    vx: 0,
    vy: 0,
    xy: new Float32Array(GUT_PINS * 2),
    previous: new Float32Array(GUT_PINS * 2),
  });
  const breakfast = exchange(scene, 'screaming', 'hotcakes');
  assert.equal(breakfast?.body.isValid(), true);
});
