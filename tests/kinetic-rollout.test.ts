import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { Footwork } from '../lib/game/crash/encores/footwork';
import { PROGRAMME } from '../lib/game/crash/comedy/director';
import { GROUND_MOVES } from '../lib/game/crash/comedy/powers';
import type { Control } from '../lib/game/game-state';
import { applyCrashFrame, stepGame, STEP } from '../lib/game/simulation';
import { random } from '../lib/game/content';
import { drop } from './support/landing';
import { matinee } from './support/act';
import { emptyRoad } from './support/road';

const keys = ['primary', 'secondary', 'special'] as const;

const starts = {
  rest: { height: 0.99, vx: 0, vy: 0 },
  fall: { height: 4, vx: 5, vy: 9 },
  crest: { height: 7, vx: 14, vy: -0.6 },
};

function pulse(pad: Control | undefined, where: keyof typeof starts = 'rest') {
  const { wreck: w, state } = drop({
    version: 11,
    ability: 'honk',
    catches: 0,
    quality: 1,
    speed: 306,
  });
  function tick() {
    stepGame(state);
    w.step(STEP);
    w.drain();
    applyCrashFrame(state, w.snapshot());
  }
  try {
    // Spend both paid moves. Exercise the ordinary inputs in the gap
    // before a second charge is available, on a fresh section of road.
    w.disassemble();
    for (let i = 0; i < 145; i++) {
      if (i === 40) w.action('primary');
      if (i === 72) w.action('secondary');
      tick();
    }
    const body = w.focus;
    const { height, vx, vy } = starts[where];
    body.setTranslation({ x: 550, y: -height }, true);
    body.setLinvel({ x: vx, y: vy }, true);
    body.setAngvel(0, true);
    body.setRotation(0, true);
    const bank = w.snapshot().show?.bank;
    assert.ok(bank && bank.turn === 1 && !bank.pot);
    if (pad) w.action(pad);
    for (let i = 0; i < 9; i++) tick();
    const start = body.linvel();
    assert.equal(w.snapshot().show?.bank, bank);
    const rotation = body.angvel();
    let rise = 0;
    for (let i = 0; i < 36; i++) {
      tick();
      rise = Math.max(rise, -body.linvel().y);
    }
    return { start, rotation, rise };
  } finally {
    w.dispose();
  }
}

void test('each free press acts on the actual chest while both paid pads are empty', async () => {
  await initPhysics();
  const control = pulse(undefined);
  const punch = pulse('primary'),
    gas = pulse('secondary'),
    slam = pulse('special');
  for (const { start } of [punch, gas, slam]) {
    assert.ok(start.x > control.start.x + 1);
    assert.ok(start.y < -1);
  }
  assert.ok(gas.start.x > punch.start.x);
  assert.ok(punch.rotation > gas.rotation);
  assert.ok(slam.start.y < gas.start.y);
});

void test('above the road with no charge, the punch adds height, gas adds range and SPLAT adds the most roll', async () => {
  await initPhysics();
  const free = pulse(undefined, 'crest');
  const punch = pulse('primary', 'crest');
  const gas = pulse('secondary', 'crest');
  const spin = pulse('special', 'crest');
  assert.ok(punch.start.y < free.start.y - 1.75);
  assert.ok(punch.start.y < gas.start.y - 1.65);
  assert.ok(gas.start.x > free.start.x + 3);
  assert.ok(gas.start.x > punch.start.x + 1);
  assert.ok(spin.rotation > punch.rotation && punch.rotation > gas.rotation);
});

void test('a falling SPLAT dives first and bounces harder on contact', async () => {
  await initPhysics();
  const idle = pulse(undefined, 'fall');
  const slam = pulse('special', 'fall');
  assert.ok(slam.start.y > idle.start.y + 1);
  assert.ok(slam.rise > idle.rise + 2 && slam.rise > 7);
});

void test('the spring cannot spend a stroke on a different driver', async (t) => {
  await initPhysics();
  const { stage, dispose } = matinee(22, 11);
  t.after(dispose);
  const limb = stage.spawn('hay', 270, -63, 99, 87).body;
  const stroke = new Footwork(stage);
  stroke.press('gas');
  stage.possess(limb);
  const v = limb.linvel();
  assert.ok(!stroke.step(STEP));
  assert.deepEqual(limb.linvel(), v);
});

void test('dentures can eject a bone when that same bone evicts the bitten prop', async (t) => {
  await initPhysics();
  const { stage, a, actor, dispose } = matinee(3, 11);
  t.after(dispose);
  const bite = stage.spawn('hay', 120, -150, 83, 70);
  while (stage.pieces.size < 79)
    stage.spawn('hay', stage.pieces.size * -150, -50, 83, 70);
  GROUND_MOVES.dentures(a, 1);
  const jaw = actor('jaws') ?? assert.fail('missing jaw');
  a.calls.touch(jaw, bite);
  a.calls.tick(1, STEP);
  assert.equal(stage.pieces.size, 80);
  assert.ok(!a.alive(bite));
  assert.ok(actor('bone'));
  stage.world.step();
});

void test('a late hit at the prop cap can exchange the tollbooth for the teeth', async (t) => {
  await initPhysics();
  const { stage, a, actor, dispose, until } = matinee(3, 11);
  t.after(dispose);
  const toll =
    PROGRAMME.find((bit) => bit.name === 'exact change') ??
    assert.fail('missing exact change stunt');
  toll.play(a);
  const till = actor('cabinet') ?? assert.fail('missing till');
  stage.focus.setTranslation({ x: -250, y: -1 }, true);
  while (stage.pieces.size < 79)
    stage.spawn('hay', stage.pieces.size * -150, -47, 52, 47);
  until(1);
  stage.spawn('hay', till.body.translation().x * 40, -242, 57, 52);
  until(2);
  assert.equal(stage.pieces.size, 80);
  assert.ok(!a.alive(till));
  assert.ok(actor('jaws'));
});

const jams = [
  {
    world: 'aviary',
    ability: 'blackhole',
    seed: 0,
    passives: ['magnet', 'acrobat', 'honey'],
  },
  {
    world: 'crypt',
    ability: 'honk',
    seed: 30,
    passives: ['balloon', 'udder', 'helmet'],
  },
  { world: 'farm', ability: 'spring', seed: 82 },
  { world: 'gut', ability: 'dentures', seed: 18 },
] as const;

function play(deal: (typeof jams)[number], mash: boolean) {
  const { state, wreck } = drop({
    ...deal,
    passives: 'passives' in deal ? [...deal.passives] : [],
    version: 11,
    quality: 0.97,
    speed: 300,
    impact: { vx: 1250, vy: 278, disaster: 3 },
  });
  const choose = random(deal.seed ^ 98);
  let next = 4,
    last = 0,
    peak = 0,
    pinned = 0;
  let descending = false,
    bounces = 0,
    airborne = 0;
  let torn = false;
  const speed = [0, 0, 0];
  try {
    for (let i = 0; i < 2600; i++) {
      if (mash && i === next && !state.wreck?.show?.stomp) {
        next += 10 + Math.floor(25 * choose());
        wreck.action(keys[Math.floor(choose() * 3)] ?? assert.fail());
      }
      stepGame(state);
      wreck.step(STEP);
      const frame = wreck.snapshot();
      wreck.drain();
      applyCrashFrame(state, frame);
      if (frame.show?.stomp?.strike)
        return {
          peak,
          pinned,
          bounces,
          airborne,
          speed,
          torn,
          boot: frame.show.stomp.at,
        };
      if (frame.show?.stomp) continue;
      const v = wreck.focus.linvel();
      const x = frame.focusX - wreck.origin;
      const t = frame.time;
      if (x > peak + 42) {
        peak = x;
        last = t;
      }
      if (t < 12.5) pinned = Math.max(pinned, t - last);
      if (v.y > 1) descending = true;
      if (v.y < -5 && descending) {
        bounces++;
        descending = false;
      }
      if (v.x > 3 && frame.focusY < -100) {
        airborne += STEP;
        if (frame.tumble?.tear.cut) torn = true;
      }
      // Equal one-second windows from full speed through the last skips.
      for (const [index, start] of [6, 11, 13.5].entries()) {
        if (t >= start && t < start + 1)
          speed[index] = (speed[index] ?? 0) + Math.abs(v.x) * STEP;
      }
      assert.ok(wreck.pieces.size <= 80);
    }
    assert.fail('no boot');
  } finally {
    wreck.dispose();
  }
}

void test('blind three-button bursts fly through pile-ups, tear in motion and run down before the boot', async () => {
  await initPhysics();
  for (const deal of jams) {
    const idle = play(deal, false),
      active = play(deal, true);
    const details = JSON.stringify({ world: deal.world, idle, active });
    assert.ok(idle.bounces >= 3 && idle.airborne > 4.5 && idle.torn, details);
    assert.ok(active.peak > idle.peak * 2 && active.peak > 5000, details);
    assert.ok(
      active.bounces >= 5 && active.airborne > 3 && active.torn,
      details,
    );
    assert.ok(active.pinned < 1.05, details);
    assert.ok(active.boot > 13.5 && active.boot < 19 && idle.boot < 9, details);
    const [fast = 0, middle = 0, slow = 0] = active.speed;
    assert.ok(fast > slow * 1.8 && middle > slow && slow > 0.25, details);
  }
});

void test('a scored air punch builds force over several frames and keeps the direction of the spin', async (t) => {
  await initPhysics();
  emptyRoad(t);
  const { wreck: w } = drop({ version: 11, ability: 'honk', catches: 0 });
  t.after(() => w.dispose());
  w.disassemble();
  // The first two volunteers arrive with their own recoil. Measure
  // the next punch on its own after both passengers have launched.
  for (let i = 0; i < 418; i++) {
    if (i === 42 || i === 255) w.action('primary');
    w.step(STEP);
  }
  const b = w.focus;
  b.setTranslation({ x: 615, y: -6 }, true);
  b.setLinvel({ x: 10, y: 0 }, true);
  b.setAngvel(-2, true);
  const v = b.linvel(),
    spin = b.angvel(),
    tilt = b.rotation();
  w.action('primary');
  assert.equal(w.snapshot().show?.calls, 2);
  assert.equal(w.snapshot().show?.bounces, 3);
  assert.deepEqual(b.linvel(), v);
  assert.equal(b.angvel(), spin);
  assert.equal(b.rotation(), tilt);
  w.step(STEP);
  const first = b.linvel();
  assert.ok(first.x > 10 && first.x < 11.5);
  for (let i = 0; i < 10; i++) w.step(STEP);
  const next = b.linvel();
  assert.ok(next.x > first.x + 1 && next.y < 0);
  assert.ok(b.angvel() < spin);
});

void test('a low edge can throw Buttercup back into the air only when it absorbed the approach', async () => {
  await initPhysics();
  // On Feast the pudding caught a haunted bone well above the road.
  for (const [outgoing, offset, rebound] of [
    [-7, 21, true],
    [22, 21, false],
    [-7, -21, false],
  ] as const) {
    const { stage, dispose } = matinee(65, 11);
    try {
      const b = stage.focus;
      b.setTranslation({ x: 0, y: -7 }, true);
      b.setLinvel({ x: 31.5, y: 8.4 }, true);
      const edge = stage.spawn('pudding', 83, offset - 280, 173, 166);
      const struck =
        stage.pieces.get(b.handle) ?? assert.fail('missing driver');
      const stroke = new Footwork(stage);
      stage.elapsed = 1.19;
      stroke.step(STEP);
      struck.arrival = b.linvel();
      b.setLinvel({ x: outgoing, y: 4.2 }, true);
      stroke.contact(struck, edge);
      for (let step = 0; step < 14; step++) {
        stage.elapsed += STEP;
        stroke.step(STEP);
      }
      if (rebound) {
        assert.ok(b.linvel().x > 10);
        assert.ok(b.linvel().y < -7);
        assert.ok(edge.body.linvel().y > 0);
      } else {
        assert.equal(b.linvel().x, outgoing);
        assert.ok(b.linvel().y > 4);
      }
    } finally {
      dispose();
    }
  }
});
