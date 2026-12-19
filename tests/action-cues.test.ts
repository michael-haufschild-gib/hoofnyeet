import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldControls } from '../app/arcade/in-field/commands';
import { initPhysics } from '../lib/game/crash';
import { createGame, type GameState } from '../lib/game/simulation';
import { until, wreck } from './support/encore';
import { controlPair } from '../app/arcade/pads';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { soapWindow } from '../lib/game/acts/shampoo';
import { RELICS } from '../lib/game/content';

function landing(): GameState {
  const s = createGame();
  s.phase = 'landing';
  s.launched = true;
  s.reactive = true;
  return s;
}

void test('the impact is a playable scene. A spent extra becomes the first crew call, then leads to the last stomp', async (t) => {
  await initPhysics();
  const world = wreck('farm', 1);
  t.after(() => world.dispose());
  const game = landing();
  const read = () => {
    game.wreck = world.snapshot();
    return fieldControls(game, false);
  };
  const first = read();
  assert.equal(first?.entrance, true);
  assert.equal(first?.left?.verb, 'KICK');
  assert.equal(first?.left?.uses, 3);
  assert.equal(first?.right?.verb, 'SPRING');
  assert.equal(first?.right?.state, 'ready');
  world.action('secondary');
  const receipt = read();
  assert.equal(receipt?.right?.uses, 1);
  assert.equal(receipt?.right?.state, 'rest');
  world.action('primary');
  assert.equal(read()?.left?.uses, 2);
  assert.equal(read()?.left?.state, 'rest');
  until(world, 0.53);
  assert.equal(read()?.left?.state, 'ready');
  // A call is legal now. Kicking first sets up the two-sided polka.
  assert.equal(read()?.right?.state, 'wait');
  assert.equal(read()?.right?.pad.disabled, false);
  assert.equal(read()?.right?.verb, 'CALL');
  world.action('secondary');
  world.action('primary');
  until(world, 0.98);
  world.action('primary');
  assert.equal(read()?.left?.verb, 'BOUNCE');
  assert.equal(read()?.left?.state, 'wait');
  assert.equal(read()?.right, undefined);
  until(world, 2.4);
  const beat = read();
  assert.equal(beat?.entrance, false);
  assert.equal(beat?.left?.state, 'ready');
  until(world, 13.411);
  const finish = read();
  assert.equal(finish?.left?.verb, 'STOMP');
  assert.equal(finish?.right, undefined);
  assert.equal(finish?.left?.pad.disabled, false);
});

void test('landed, airborne, paid and paused poses never leave stale prompts', async (t) => {
  await initPhysics();
  const world = wreck('farm', 0);
  t.after(() => world.dispose());
  const s = landing();
  assert.equal(fieldControls(s, false), undefined);
  s.wreck = world.snapshot();
  const waiting = { ...s.wreck, show: crashLineup(boardingOrder('farm', 1)) };
  for (const game of [
    { ...s, paused: true },
    { ...s, phase: 'replay' as const },
    { ...s, phase: 'results' as const },
    { ...s, failed: true },
    { ...s, wreck: { ...waiting, settled: true } },
  ])
    assert.equal(fieldControls(game, false), undefined);
  s.phase = 'flight';
  s.wreck = null;
  s.crew = boardingOrder('farm', 21);
  s.bill = { opening: 'bubbles', apex: 'shoal', finale: 'invasion' };
  s.phaseTime = soapWindow(s) + 0.17;
  s.flaps = 2;
  const flight = fieldControls(s, false);
  assert.equal(flight?.left?.verb, 'FLAP');
  assert.equal(
    fieldControls({ ...s, contentVersion: 9 }, false)?.left?.verb,
    'POP!',
  );
  assert.equal(flight?.left?.state, 'ready');
  s.flapCooldown = 0.69;
  assert.equal(fieldControls(s, false)?.left, undefined);
});

void test('ability and crew badges match real availability, even during the polka and last grace window', async (t) => {
  await initPhysics();
  const world = wreck('carnival', 4);
  t.after(() => world.dispose());
  const s = landing();
  let seen = 0;
  for (const time of [
    0, 0.35, 0.722, 1.1, 1.53, 1.96, 2.29, 2.54, 3.62, 4.155, 5.72, 7.65, 9.183,
    10.56, 12.92, 13.312,
  ]) {
    until(world, time);
    s.wreck = world.snapshot();
    const advertised = fieldControls(s, true);
    const pair = controlPair(s, false, true);
    if (advertised?.left) assert.deepEqual(advertised.left.pad, pair.primary);
    if (advertised?.right)
      assert.deepEqual(advertised.right.pad, pair.secondary);
    for (const rank of [advertised?.left, advertised?.right]) {
      if (rank?.state === 'ready') {
        seen++;
        assert.equal(rank.pad.disabled, false);
      }
    }
    if (advertised?.left?.state === 'ready') world.action('primary');
    if (advertised?.right?.state === 'ready') world.action('secondary');
  }
  assert.ok(seen >= 8);
  const abilityNames = new Set<string>();
  for (const gear of RELICS.filter((item) => item.ability)) {
    if (!gear.ability || !s.wreck) continue;
    s.ability = gear.ability;
    s.wreck = { ...s.wreck, abilityReady: true, show: undefined };
    const button = fieldControls(s, false)?.right;
    if (!button) assert.fail('Missing extra ' + gear.ability);
    abilityNames.add(button.verb);
    assert.equal(button.state, 'ready');
    assert.ok(button.verb.length <= 7);
  }
  assert.equal(abilityNames.size, 12);
});
