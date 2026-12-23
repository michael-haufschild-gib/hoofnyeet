import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { Act } from '../lib/game/crash/comedy/act';
import { peelAway } from '../lib/game/crash/comedy/bottleneck';
import { GROUND_MOVES } from '../lib/game/crash/comedy/powers';
import { ContactPass } from '../lib/game/crash/contact-load';
import { Jet } from '../lib/game/crash/encores/jet';
import { matinee } from './support/act';

function hit(t: TestContext, normal: number, slide: number, version = 11) {
  const { stage, a, log, dispose } = matinee(213, version);
  t.after(dispose);
  stage.elapsed = 0.45;
  const hero = a.hero;
  if (!hero) assert.fail('missing torso');
  hero.arrival = { x: slide, y: normal };
  const pass = new ContactPass(stage, 0);
  pass.observe(hero);
  pass.flush(log);
  return { bruise: log.trauma, crush: log.crush };
}

void test('only a blow into the surface can rupture a wound, however fast the skid', async (t) => {
  await initPhysics();
  assert.deepEqual(hit(t, 0, 55), { bruise: 1, crush: 0 });
  const scrape = hit(t, 9, 21);
  const bruise = hit(t, 17, 21);
  const crash = hit(t, 32, 21);
  assert.equal(scrape.bruise, bruise.bruise);
  assert.ok(bruise.crush > scrape.crush);
  assert.ok(crash.crush > bruise.crush);
  assert.deepEqual(hit(t, 32, 0), crash);
  assert.deepEqual(hit(t, 32, 100), crash);
  assert.equal(hit(t, 32, 21, 10).crush, 0);
});

for (const power of ['dentures', 'honk'] as const) {
  void test(`a paid ${power} attack clears the next obstacle instead of slamming into the driver`, async (t) => {
    await initPhysics();
    for (const vx of [0, 18, 40]) {
      const { a, stage, actors, dispose } = matinee(716, 11);
      t.after(dispose);
      stage.focus.setLinvel({ x: vx, y: 0 }, true);
      GROUND_MOVES[power](new Act(a), 3);
      const charges = actors().filter((p) => p.body !== stage.focus);
      assert.equal(charges.length, power === 'honk' ? 6 : 1);
      for (const p of charges) {
        assert.ok(p.body.translation().x > 0, p.part);
        assert.ok(p.body.linvel().x > vx, p.part);
      }
    }
  });
}

void test('a jammed jet can lift spent scenery once, only at real contact', async (t) => {
  await initPhysics();
  const { stage, tick, dispose } = matinee(21, 11);
  t.after(dispose);
  const block = stage.spawn('baler', 67, -40, 64, 67);
  const far = stage.spawn('baler', -102, -40, 64, 67);
  block.afterRole = far.afterRole = 'surprise';
  block.scored = far.scored = true;
  tick();
  const jet = new Jet();
  jet.fire(stage, 18);
  const first = stage.elapsed;
  const net = stage.focus.linvel().x;
  stage.elapsed = first + 0.06;
  jet.tick(stage);
  assert.ok(Math.abs(block.body.linvel().x) < 1);
  stage.elapsed = first + 0.15;
  jet.tick(stage);
  assert.ok(block.body.linvel().x >= 14);
  assert.ok(block.body.linvel().y < -16);
  assert.ok(Math.abs(far.body.linvel().x) < 1);
  block.body.setLinvel({ x: 0, y: 0 }, true);
  stage.elapsed = first + 0.3;
  jet.tick(stage);
  assert.equal(block.body.linvel().x, 0);
  assert.ok(Math.abs(stage.focus.linvel().x - net - 18) < 0.01);
});

void test('exhaust respects incoming props, vehicles, protection and archive rules', async (t) => {
  await initPhysics();
  for (const version of [10, 11]) {
    const { stage, tick, dispose } = matinee(21, version);
    t.after(dispose);
    const p = stage.spawn('baler', 67, -40, 64, 67);
    tick();
    const clear = () => {
      p.body.setLinvel({ x: 0, y: 0 }, true);
      peelAway(stage, stage.connectedBodies(), 18);
      return p.body.linvel().x;
    };
    p.afterRole = 'first';
    assert.equal(clear(), 0);
    p.scored = p.protected = true;
    assert.equal(clear(), 0);
    p.protected = false;
    p.afterRole = 'vehicle';
    assert.equal(clear(), 0);
    p.afterRole = 'first';
    assert.equal(clear(), version === 11 ? 14 : 0);
    p.afterRole = undefined;
    assert.equal(clear(), 14);
  }
});
