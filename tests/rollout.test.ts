import { menu } from './support/menu';
import { Coast } from '../lib/game/crash/comedy/coast';
import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { roadSpeed, sceneRate } from '../lib/game/data/motion-clock';
import { ringAt, RINGS } from '../lib/game/catalogue/encores/banking';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { until } from './support/encore';

const launch = { speed: 270, quality: 0.94, version: 10 };

void test('same clock from first roll through empty bank, brake, boot and pile', async (t) => {
  await initPhysics();
  const { wreck, state } = drop(launch);
  t.after(() => wreck.dispose());
  const rates = new Set<number>();
  const phases = new Set<string>();
  for (let i = 0; i < 24 / STEP; i++) {
    wreck.step(STEP);
    if (i % 6 || wreck.elapsed < 0.6) continue;
    const frame = wreck.snapshot();
    state.phaseTime = frame.time;
    state.wreck = frame;
    const { bank, stomp } = frame.show ?? {};
    phases.add(
      stomp ? (stomp.strike ? 'strike' : 'stomp') : (bank?.state ?? ''),
    );
    rates.add(sceneRate(state));
    if (frame.settled) break;
  }
  assert.deepEqual([...phases], ['live', 'bust', 'stomp', 'strike']);
  assert.equal(rates.size, 1, 'no fast-forward as the camera follows the roll');
});

void test('hands off after four taps puts every point in the boot without relighting the engine', async (t) => {
  await initPhysics();
  const { wreck } = drop({ ...launch, passives: ['auditor'] });
  t.after(() => wreck.dispose());
  for (const at of [0.23, 2.48, 3.45, 4.72]) {
    until(wreck, at);
    wreck.action('primary');
  }
  const open = wreck.snapshot().show?.bank;
  assert.ok(open && open.pot > 9000);
  until(wreck, ringAt(RINGS.count - 1) + RINGS.green - STEP);
  assert.equal(wreck.snapshot().show?.bank?.state, 'live');
  const before = wreck.snapshot();
  wreck.drain();
  until(wreck, 13.3);
  const bank = wreck.snapshot().show?.bank;
  assert.equal(bank?.paid, open.pot);
  assert.equal(bank?.pot, 0);
  assert.equal(bank?.boosts, undefined);
  assert.equal(bank?.shoe?.points, open.pot);
  assert.equal(bank?.shoe?.bounces, 4);
  assert.equal(
    wreck.drain().some((e) => e.sound === 'pig-turbo'),
    false,
  );
  assert.ok(wreck.boostUntil < wreck.elapsed);
  assert.ok(
    wreck.snapshot().havoc >= before.havoc + open.pot + 400,
    'keep earned gear payouts',
  );
  assert.equal(open.paid, undefined);
  until(wreck, 22);
  assert.equal(wreck.snapshot().show?.stomp?.strike?.points, open.pot);
});

void test('right hand ignites now, then builds up to road speed over several phone frames', async (t) => {
  await initPhysics();
  const { wreck } = drop(launch);
  t.after(() => wreck.dispose());
  until(wreck, 2.11);
  wreck.action('primary');
  until(wreck, 2.52);
  const speed = () => wreck.focus.linvel().x;
  const initial = speed();
  wreck.action('secondary');
  assert.equal(wreck.snapshot().show?.bank?.boosts?.length, 1);
  assert.ok(wreck.drain().some((e) => e.sound === 'pig-turbo'));
  assert.ok(speed() <= Math.max(0, initial) + 7, 'no step change to peak');
  const speeds = [];
  for (let i = 1; i <= 10; i++) {
    until(wreck, 2.52 + i * 0.039);
    speeds.push(speed());
  }
  const top = Math.max(...speeds);
  assert.ok(top > 44 && top < 88, speeds.join());
  assert.ok(Math.max(...speeds.slice(0, 2)) < top * 0.84, speeds.join());
  assert.ok(speeds.indexOf(top) >= 4);
});

void test('sixth and tenth bounces still pay on touch and never fire straight to warp speed', async (t) => {
  await initPhysics();
  const { wreck } = drop(launch);
  t.after(() => wreck.dispose());
  for (let i = 0; i < RINGS.count; i++) {
    until(wreck, ringAt(i) - 0.51);
    wreck.action('primary');
    assert.equal(wreck.snapshot().show?.bounces, i + 1);
    if (![6, 10].includes(i + 1)) continue;
    assert.equal(wreck.snapshot().show?.bank?.boosts?.at(-1)?.bounces, i + 1);
    assert.ok(wreck.focus.linvel().x <= 40, 'a bounce impulse before thrust');
    until(wreck, wreck.elapsed + 0.33);
    assert.ok(
      wreck.focus.linvel().x > 36,
      'earned power must still launch the wreck',
    );
  }
  until(wreck, 22);
  const show = wreck.snapshot().show;
  assert.equal(show?.bank?.shoe, undefined);
  assert.equal(show?.stomp?.strike?.points, show?.bank?.paid);
});

void test('getting wedged pops the wreck clear without refilling its horizontal tank', async (t) => {
  await initPhysics();
  const { wreck, state } = drop(launch);
  t.after(() => wreck.dispose());
  const coast = new Coast(state);
  const body = wreck.focus;
  for (const at of [1, 4, 7, 10, 12]) {
    body.setTranslation({ x: at * 30, y: -1.5 }, true);
    let freed = false;
    for (let tick = 0; tick < 32; tick++) {
      body.setLinvel({ x: 0, y: 0 }, true);
      wreck.elapsed = at + tick * STEP;
      if (coast.step(wreck, STEP, false)) {
        freed = true;
        break;
      }
    }
    assert.equal(freed, true, 'real obstruction must clear');
    assert.ok(body.linvel().y < -7);
    assert.ok(body.linvel().x <= 12, 'no instant return to full speed');
  }
});

void test('live rollout speed measures the same forward metres and seconds the player sees', (t) => {
  const { game, screens } = menu();
  t.after(() => game.dispose());
  game.screen = 'game';
  const s = game.state;
  Object.assign(s, {
    reactive: true,
    phase: 'landing',
    phaseTime: 3,
    filmTime: 5,
    distance: 436.75,
  });
  game.frames = [
    { ...s, phase: 'flight', time: 4.65, distance: 411 },
    { ...s, time: 4.875, distance: 418 },
    { ...s, time: 4.94, distance: 422 },
    { ...s, time: 5 },
  ];
  const display = () => {
    game.publish();
    return screens.at(-1)?.game.roadSpeed;
  };
  assert.equal(display(), 150);
  assert.equal(display(), 150);
  // A hit stop, a wall or a backwards spin adds nothing to best distance.
  game.frames.push({ ...s, time: 5.05 });
  s.filmTime = 5.18;
  assert.equal(display(), 0);
  s.contentVersion = 9;
  assert.equal(display(), undefined);
  s.contentVersion = 10;
  s.phase = 'flight';
  assert.equal(display(), undefined);
  assert.ok(
    !('roadSpeed' in s),
    'derived speed never changes physics or saves',
  );
});

void test('a spent charge flips a loose obstacle out of the way without kicking the boss or distant cast', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(launch);
  t.after(() => w.dispose());
  until(w, 2.2);
  w.action('primary');
  until(w, 2.5);
  const focus = w.focus;
  focus.setTranslation({ x: 131, y: -10 }, true);
  focus.setRotation(0, true);
  focus.setLinvel({ x: 8, y: 0 }, true);
  const prop = (dx: number) =>
    w.spawn('pelican', 131 * 40 + dx, -400, 106, 110);
  const bird = prop(66);
  const boss = prop(-72);
  boss.boss = true;
  const spare = prop(390);
  w.step(STEP);
  const v = boss.body.linvel(),
    far = spare.body.linvel();
  w.action('secondary');
  assert.equal(w.snapshot().show?.bank?.boosts?.length, 1);
  assert.deepEqual(boss.body.linvel(), v);
  assert.deepEqual(spare.body.linvel(), far);
  assert.ok(bird.body.linvel().y < -12, 'peel the bird up over the ribs');
  assert.ok(Math.abs(bird.body.angvel()) > 4, 'send it spinning');
});

void test('the last gas payout survives a glass spill, a jackpot or the surgeon cutting loose', async (t) => {
  await initPhysics();
  for (const shots of [-1, 0, 1, 3]) {
    const finale = shots < 0 ? 'surgery' : 'billiards';
    const { wreck } = drop({
      ...launch,
      finale,
      world: 'afterlife',
      seed: 788816,
    });
    t.after(() => wreck.dispose());
    const flippers = [9.85, 11.1, 12.62].slice(0, Math.max(0, shots));
    for (const at of [0.23, 2.48, ...flippers]) {
      until(wreck, at);
      wreck.action('primary');
    }
    until(wreck, 13.2);
    const paid = wreck.snapshot();
    assert.ok(paid.show?.bank?.shoe?.points);
    assert.match(paid.caption, /UNSPENT GAS/);
    until(wreck, 13.91);
    const out = wreck.snapshot();
    if (shots < 0) assert.ok(out.show?.surgery?.cutAt);
    else {
      const table = out.show?.pinball;
      assert.equal(table?.shots.length, shots);
      assert.equal(!!table?.puntAt, shots === 3);
    }
    assert.equal(out.caption, paid.caption, finale + ' ' + shots);
    assert.equal(out.show?.bank?.paid, paid.show.bank.paid);
  }
});

void test('the paused speed follows actual recoil and recovery behind a previous record', async (t) => {
  await initPhysics();
  const { state: s, wreck } = drop({ ...launch, version: 11 });
  t.after(() => wreck.dispose());
  s.paused = true;
  s.filmTime = 5;
  s.distance = 677;
  const history = [{ ...s, time: 4.85 }];
  for (const speed of [-500, 0, 500]) {
    s.wreck = { ...wreck.snapshot(), velocityX: speed };
    assert.equal(roadSpeed(s, history), speed === 0 ? 0 : 75);
    assert.equal(s.distance, 677);
  }
  s.hitStop = 0.06;
  assert.equal(roadSpeed(s, history), 0);
});
