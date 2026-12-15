import assert from 'node:assert/strict';
import test from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { modifiers, WORLDS, type WorldId } from '../lib/game/content';
import {
  act,
  createGame,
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
  const opportunities = new Set<number>();
  const wings: number[] = [];
  const rolls: number[] = [];
  for (let i = 0; i < hz * 24 && s.phase === 'flight'; i++) {
    if (i % (hz / 15) === 0) previous = controlPair(s, false);
    const { primary, secondary } = previous;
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
    if (left > hz * wait) {
      if (primary.label === 'DIVE') wings.push(s.phaseTime);
      act(s, 'primary');
      left = 0;
    }
    for (let j = 0; j < 120 / hz; j++) stepGame(s);
  }
  assert.equal(s.phase, 'landing');
  const hits = s.events.filter((e) => e.sound === 'water').length;
  return { s, opportunities, wings, rolls, hits };
}

void test('holding one wing for the fish keeps a full first trio on a 15 Hz phone', () => {
  const timings = [];
  for (const seed of [2, 1, 6]) {
    const { s, wings, rolls, hits } = play(
      onSpring('farm', seed, [], true),
      15,
      0.2,
      true,
    );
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
  assert.ok(early !== undefined && early < -0.24);
  assert.ok(during !== undefined && during > 0 && during < 0.34);
  assert.ok(late !== undefined && late > 0.48);
});

void test('a visible dive is catchable at both redraw rates in every world, even with beans or fast turns', () => {
  let total = 0;
  for (const { id } of WORLDS) {
    for (const hz of [15, 60]) {
      for (const kit of [
        [],
        ['wings', 'beans', 'tailwind', 'feather'],
        ['acrobat'],
      ]) {
        const { s, hits, wings, opportunities } = play(
          onSpring(id, 1, kit),
          hz,
          0.2,
        );
        const label = [id, hz, kit].join('/');
        assert.equal(hits, wings.length, label);
        assert.equal(hits, opportunities.size, label);
        assert.ok(hits >= 1, label);
        assert.equal(s.crew?.team[2]?.perfect, true, label);
        assert.ok(s.flaps >= 0, label);
        total += hits;
      }
    }
  }
  assert.ok(total > 36);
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
