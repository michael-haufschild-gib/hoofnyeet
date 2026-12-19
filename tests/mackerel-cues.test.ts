import assert from 'node:assert/strict';
import test from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { modifiers, WORLDS, type WorldId } from '../lib/game/content';
import {
  act,
  createGame,
  PHYSICS,
  stepGame,
  TRACK,
  type GameState,
} from '../lib/game/simulation';

function onSpring(
  world: WorldId,
  seed: number,
  equipment: string[],
  one = false,
) {
  const s = createGame();
  const mod = applyChallenge(
    modifiers(equipment, world),
    one ? 'one-flap' : 'standard',
  );
  Object.assign(s, {
    world,
    seed,
    mod,
    equipment,
    reactive: true,
    bill: { opening: 'inspector', apex: 'shoal', finale: 'carriage' },
    weather: { since: 0 },
    phase: 'compression',
    phaseTime: TRACK.compressionTime,
    x: TRACK.trampoline,
    quality: 0.94,
    speed: 301,
    maxFlaps: mod.maxFlaps,
    flaps: mod.maxFlaps,
  });
  stepGame(s);
  return s;
}

// Wait for the pad, then give a human a few more frames to respond.
function play(s: GameState, hz: number, wait: number, reserve = false) {
  let left = 0,
    right = 0;
  let previous = controlPair(s, false);
  const passes = new Set<number>();
  const opportunities = new Set<number>();
  const wings: number[] = [];
  const rolls: number[] = [];
  for (let i = 0; i < hz * 24 && s.phase === 'flight'; i++) {
    if (i % (hz / 15) === 0) previous = controlPair(s, false);
    const { primary, secondary } = previous;
    if (s.crew?.fish) passes.add(s.crew.fish.at);
    if (primary.label === 'DIVE') {
      assert.equal(primary.disabled, false);
      assert.equal(primary.hot, true);
      opportunities.add(s.crew?.fish?.at ?? -1);
    }
    const extra = !reserve && secondary.detail === 'Flap for style';
    left = !primary.disabled && (primary.hot || extra) ? left + 1 : 0;
    right = !secondary.disabled && secondary.hot ? right + 1 : 0;
    if (right > hz * 0.2) {
      act(s, 'secondary');
      rolls.push(s.phaseTime);
      right = 0;
    }
    if (left > Math.ceil(hz * wait)) {
      if (primary.label === 'DIVE') wings.push(s.phaseTime);
      act(s, 'primary');
      left = 0;
    }
    for (let j = 0; j < 120 / hz; j++) stepGame(s);
  }
  assert.equal(s.phase, 'landing');
  const hits = s.events.filter((e) => e.sound === 'water').length;
  return { s, opportunities, passes, wings, rolls, hits };
}

void test('holding one wing for the fish keeps a full first trio on a 15 Hz phone', () => {
  for (const version of [9, 10]) {
    const timings = [];
    for (const seed of [2, 1, 6]) {
      const source = onSpring('farm', seed, [], true);
      source.contentVersion = version;
      const { s, wings, rolls, hits } = play(source, 15, 0.2, true);
      const flap = wings[0],
        catchRoll = rolls[1];
      if (flap === undefined || catchRoll === undefined)
        assert.fail('Missing dive or second roll');
      timings.push(flap - catchRoll);
      assert.equal(hits, 1);
      assert.equal(s.crew?.team[2]?.perfect, true);
      assert.equal(s.crew?.team[2]?.stampede, true);
      assert.equal(s.flaps, 0);
    }
    const [early, during, late] = timings;
    if (version === 10) {
      // The seat now opens as soon as a bubble appears, 550 ms earlier.
      assert.ok(early !== undefined && early > 0 && early < 0.2);
      assert.ok(during !== undefined && during > 0.5 && during < 0.77);
      assert.ok(late !== undefined && late > 1);
      continue;
    }
    assert.ok(early !== undefined && early < -0.24);
    assert.ok(during !== undefined && during > 0 && during < 0.34);
    assert.ok(late !== undefined && late > 0.48);
  }
});

void test('a visible dive is catchable at both redraw rates in every world, even with beans or fast turns', () => {
  let total = 0;
  const rates = [15, 60].flatMap((hz) =>
    [0.2, 0.3].map((wait) => ({ hz, wait })),
  );
  for (const { id } of WORLDS) {
    for (const { hz, wait } of rates) {
      for (const kit of [
        [],
        ['wings', 'beans', 'tailwind', 'feather'],
        ['acrobat'],
      ]) {
        const { s, hits, wings, opportunities, passes } = play(
          onSpring(id, 1, kit),
          hz,
          wait,
        );
        const label = [id, hz, wait, kit].join('/');
        assert.deepEqual(opportunities, passes, label);
        assert.equal(hits, wings.length, label);
        assert.equal(hits, opportunities.size, label);
        assert.ok(hits >= 1, label);
        assert.equal(s.crew?.team[2]?.perfect, true, label);
        assert.ok(s.flaps >= 0, label);
        total += hits;
      }
    }
  }
  assert.ok(total > WORLDS.length * rates.length * 3, 'missing repeat passes');
});

void test('both Uranus fish give a full reaction window after the primary pad changes', () => {
  for (const hz of [15, 60]) {
    for (const wait of [0.2, 0.3]) {
      const kit = ['wings', 'beans', 'tailwind', 'feather'];
      const { s, hits, wings, opportunities } = play(
        onSpring('uranus', 1, kit),
        hz,
        wait,
      );
      const label = [hz, wait].join('/');
      assert.equal(opportunities.size, 2, label);
      assert.equal(wings.length, 2, label);
      assert.equal(hits, 2, label);
      assert.equal(s.flaps, s.maxFlaps - 2, label);
      assert.ok(s.crew?.fish?.ride && s.crew.fish.ride.push > 0, label);
    }
  }
});

void test('a wing still recharging when the dive opens cannot summon a split-second fish on v10', () => {
  for (const version of [7, 8, 9, 10]) {
    const s = onSpring('farm', 2, []);
    s.contentVersion = version;
    for (let i = 0; i < 300; i++) {
      if (i === 99) act(s, 'secondary');
      if (i === 172) act(s, 'primary');
      stepGame(s);
    }
    assert.equal(s.crew?.team.length, 1);
    assert.equal(s.flaps, s.maxFlaps - 1);
    assert.equal(!!s.crew?.fish, version < 10);
  }
});

void test('a low-gravity skim cannot promise a fish that will be out of reach mid-cue', () => {
  const s = onSpring('moon', 1, ['wings', 'feather']);
  for (let i = 0; i < 190; i++) {
    if (i === 99) act(s, 'secondary');
    stepGame(s);
  }
  if (!s.crew?.team.length) assert.fail('Missing first rider');
  s.crew = { ...s.crew, order: ['moonique', 'flaps'] };
  // Buttercup peaks just below the stream with the seal's fish due in 1.35 s.
  s.phaseTime = 1.675;
  s.y = PHYSICS.jetstreamAltitude + 6;
  s.vy = -2;
  for (let i = 0; i < 165; i++) stepGame(s);
  assert.equal(s.crew.fish, undefined);
});

void test('early taps and slower thumbs can meet the same fish without a second pair of buttons', () => {
  for (const hz of [15, 60]) {
    for (const wait of [0.13, 0.25, 0.32]) {
      const { s, hits } = play(onSpring('candy', 8, [], true), hz, wait, true);
      assert.equal(hits, 1, hz + ' Hz ' + wait);
      assert.equal(s.events.filter((e) => e.kind === 'flap').length, 1);
    }
  }
});

void test('the first lit tick is safe, and earlier ordinary flaps cannot start a dive', () => {
  for (const seed of [2, 1, 6]) {
    const s = onSpring('farm', seed, [], true);
    for (let i = 0; i < 550; i++) {
      if (i === 99) act(s, 'secondary');
      const lead = (s.crew?.fish?.at ?? 0) - s.phaseTime;
      if (lead > 0.8 && lead < 0.815) {
        assert.equal(controlPair(s, false).primary.label, 'FLAP');
        const early = { ...s, events: [] };
        act(early, 'primary');
        assert.equal(early.crew?.fish?.dive, undefined);
      }
      if (controlPair(s, false).primary.label === 'DIVE') act(s, 'primary');
      stepGame(s);
    }
    assert.ok(s.crew?.fish?.ride, 'First green tick ' + seed);
  }
});
