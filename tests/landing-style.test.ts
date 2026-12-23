import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  LANDINGS,
  stepGame,
  type GameState,
  type LandingId,
} from '../lib/game/simulation';
import { quickWorlds } from '../lib/game/campaign';
import { HARD_IMPACT } from '../lib/game/catalogue/landing-timeline';
import { WORLDS } from '../lib/game/content';
import { type ChallengeRule } from '../lib/game/catalogue/challenge-rules';
import { routineScore, spiralEntry } from '../lib/game/routine';
import { replayFrame } from '../lib/game/replay';
import { isKitWorld } from '../lib/game/catalogue/kits';
import { SPECIALS } from '../lib/game/catalogue/specials';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import {
  takeoff,
  follow,
  singleRoll,
  type Approach,
  type Input,
} from './support/landing';
import { localTrick, until } from './support/encore';

const rates = [15, 60];
const rules: ChallengeRule[] = ['standard', 'one-flap'];
const launches = WORLDS.flatMap(({ id }) =>
  rates.flatMap((hz) => rules.map((rule) => ({ id, hz, rule }))),
);
const approaches: Approach[] = ['centre', 'green', 'trot'];

void test('one well-aimed launch reaches all eight endings by varying only the roll press in every world', () => {
  const endings: [LandingId, Input][] = [
    ['dignified', () => {}],
    ['mud', singleRoll(() => true)],
    ['accordion', singleRoll((s) => s.vy >= -40)],
    ['ballet', singleRoll((s) => s.vy > 0 && s.y >= -210)],
    // Leave one phone tick to begin the last quarter-turn, even with
    // the extra descent speed from the gold launch.
    ['sheep', singleRoll((s) => s.vy > 0 && s.y >= -148)],
    ['fence', singleRoll((s) => s.vy > 0 && s.y >= -100)],
    ['haystack', singleRoll((s) => s.vy > 0 && s.y >= -55)],
    ['cartwheel', singleRoll((s) => s.vy > 0 && s.y >= -18)],
  ];
  for (const { id, hz, rule } of launches) {
    const launch = takeoff(id, hz, rule);
    const seen = new Set<LandingId>();
    for (const [expected, press] of endings) {
      const s = follow(launch, hz, press);
      assert.equal(s.landing, expected, id + ' at ' + hz + ' Hz');
      assert.equal(s.message, LANDINGS[expected].award);
      seen.add(s.landing);
    }
    assert.deepEqual(seen, new Set(Object.keys(LANDINGS)));
  }
});

function fromHere(s: GameState) {
  const branch = { ...s, rings: [...s.rings], events: [] };
  act(branch, 'secondary');
  for (let i = 0; i < 360 && branch.phase === 'flight'; i++) stepGame(branch);
  assert.equal(branch.phase, 'landing');
  return branch;
}

function spendFlaps(s: GameState) {
  if (s.vy >= -10 && s.flaps && !s.flapCooldown) act(s, 'primary');
}

function starts(from: GameState, hz: number) {
  let consecutive = 0,
    longest = 0;
  const bails = new Map<LandingId, number>();
  const s = follow(from, hz, (sample) => {
    spendFlaps(sample);
    if (sample.vy <= 0 || sample.y < -250) return;
    const contact = fromHere(sample);
    const routine = contact.routine;
    const last = routine?.elements.at(-1);
    if (!routine || !last) assert.fail('A roll was lost on contact');
    assert.equal(contact.style, routineScore(routine));
    if (!last.clean) {
      assert.deepEqual([last.base, last.bonus, routine.finish], [0, 0, 0]);
      bails.set(contact.landing, (bails.get(contact.landing) ?? 0) + 1);
    }
    if (last.trick === 'spiral' && last.clean) {
      assert.equal(contact.landing, 'ballet');
      assert.equal(last.low, true);
      assert.equal(last.bonus, 105);
      consecutive++;
      longest = Math.max(longest, consecutive);
    } else consecutive = 0;
  });
  assert.equal(s.flaps, 0);
  return { longest, bails };
}

void test('Death Spiral has at least five consecutive starts at 15 Hz after the last flap even on a slow trot', () => {
  for (const { id, hz, rule } of launches) {
    for (const approach of approaches) {
      const { longest } = starts(takeoff(id, hz, rule, approach), hz);
      const required = Math.ceil(hz * 0.3);
      assert.ok(
        longest >= required,
        [id, hz, rule, approach, longest].join(' '),
      );
    }
  }
});

void test('even a 200 ms delay from the first spiral cue leaves time to finish on a stock pony', () => {
  for (const { id, hz, rule } of launches)
    for (const approach of approaches) {
      let cue = 0;
      const s = follow(takeoff(id, hz, rule, approach), hz, (sample) => {
        spendFlaps(sample);
        if (sample.flaps || !spiralEntry(sample)) return;
        cue++;
        if (cue === 1 + hz / 5) act(sample, 'secondary');
      });
      const last = s.routine?.elements.at(-1);
      assert.equal(s.flaps, 0);
      assert.equal(last?.trick, 'spiral');
      assert.equal(last?.clean, true);
      assert.equal(last?.low, true);
      assert.equal(s.landing, 'ballet');
    }
});

void test('a late roll offers four steerable impacts even at phone cadence and pays no points for the bail', () => {
  const poses: LandingId[] = ['haystack', 'fence', 'sheep', 'cartwheel'];
  for (const { id, hz, rule } of launches) {
    const { bails } = starts(takeoff(id, hz, rule), hz);
    for (const name of poses)
      assert.ok((bails.get(name) ?? 0) >= hz / 6, id + ' ' + name);
  }
});

void test('one flap sets up either a single axel or a linked triple for the ballet', () => {
  for (const version of [7, 10])
    for (const { id } of quickWorlds(version))
      for (const hz of rates) {
        const launch = takeoff(
          id,
          hz,
          'one-flap',
          'centre',
          ['spring'],
          version,
        );
        for (const count of [1, 2, 3]) {
          const s = follow(launch, hz, (s) => {
            if (s.flaps) act(s, 'primary');
            else if (!s.flipActive && s.flips < count) act(s, 'secondary');
          });
          const last = s.routine?.elements.at(-1);
          assert.equal(last?.trick, count === 1 ? 'axel' : 'corkscrew');
          assert.equal(last?.chain, count);
          // From v8 a centred catch can drive the double into the UFO,
          // but that extra speed never spoils the single or triple.
          const double =
            version >= 8 && s.impactSpeed > HARD_IMPACT ? 'accordion' : 'mud';
          assert.equal(
            s.landing,
            count === 2 ? double : 'ballet',
            id + ' v' + version,
          );
        }
      }
});

void test('an open wash line catches the splits, while a bean-powered flourish still needs a mud bath', () => {
  for (const beans of [false, true]) {
    const launch = takeoff(
      'farm',
      15,
      'standard',
      'centre',
      beans ? ['beans', 'spring'] : ['spring'],
    );
    const s = follow(launch, 15, (s) => {
      if (!s.flips && !s.flipActive) act(s, 'secondary');
      if (s.flaps === 3 && s.flipProgress > 0.3) act(s, 'primary');
    });
    assert.equal(s.routine?.elements.at(-1)?.trick, beans ? 'bean' : 'star');
    assert.equal(s.landing, beans ? 'mud' : 'fence');
  }
});

void test('three gastric axels turn a feet-first wipeout into an emergency mud bath without scoring the bail', () => {
  for (const { id } of WORLDS)
    for (const hz of rates) {
      const launch = takeoff(id, hz, 'standard', 'centre', ['beans', 'spring']);
      for (const count of [2, 3]) {
        const s = follow(launch, hz, (s) => {
          if (s.flips === count) {
            if (!s.flipActive && s.vy > 0 && s.y >= -19) act(s, 'secondary');
          } else if (!s.flipActive) act(s, 'secondary');
          else if (s.flipProgress > 0.3 && s.flaps === s.maxFlaps - s.flips)
            act(s, 'primary');
        });
        const last = s.routine?.elements.at(-1);
        assert.equal(s.routine?.counts.bean, count);
        assert.equal(last?.clean, false);
        assert.equal(last?.bonus, 0);
        assert.equal(s.landing, count === 3 ? 'mud' : 'cartwheel');
      }
    }
});

void test('a layback finished near the turf gets the ghost instead of another high-altitude abduction', () => {
  for (const { id } of WORLDS)
    for (const hz of rates) {
      const launch = takeoff(id, hz, 'one-flap');
      const s = follow(
        launch,
        hz,
        singleRoll((s) => s.vy >= 103),
      );
      const last = s.routine?.elements.at(-1);
      assert.equal(last?.trick, 'layback');
      assert.equal(last?.low, true);
      assert.equal(s.landing, 'dignified');
    }
});

void test('a plain tuck still attracts the UFO when a tailwind drives the pony into a hard impact', () => {
  const press = singleRoll(() => true);
  for (const hz of rates) {
    const normal = follow(takeoff('office', hz, 'standard'), hz, press);
    const wind = takeoff('office', hz, 'standard', 'centre', [
      'tailwind',
      'spring',
    ]);
    const fast = follow(wind, hz, press);
    assert.equal(normal.routine?.elements.at(-1)?.trick, 'tuck');
    assert.equal(fast.routine?.elements.at(-1)?.trick, 'tuck');
    assert.ok(fast.impactSpeed > normal.impactSpeed);
    assert.equal(normal.landing, 'mud');
    assert.equal(fast.landing, 'accordion');
    const previous = follow({ ...wind, contentVersion: 6 }, hz, press);
    assert.equal(previous.landing, 'accordion');
  }
});

void test('early jumps without any trick keep their original mix of landings, even at phone cadence', () => {
  const outcomes = new Set<LandingId>();
  for (const { id } of WORLDS)
    for (const hz of rates) {
      const launch = takeoff(id, hz, 'standard', 'green', ['spring'], 9);
      const result = follow(launch, hz, () => {});
      const original = follow({ ...launch, contentVersion: 6 }, hz, () => {});
      assert.equal(result.landing, original.landing);
      outcomes.add(result.landing);
    }
  assert.equal(outcomes.size, 6);
});

void test('every assisted leap still hits dead centre, with fresh crashes for a passenger who only watches', () => {
  for (const hz of rates) {
    const endings = new Set<LandingId>();
    for (const { id } of WORLDS) {
      const a = takeoff(id, hz, 'standard', 'green');
      const b = follow(a, hz, () => {});
      assert.equal(a.quality, 1);
      assert.equal(b.failed, false);
      assert.equal(b.flips, 0);
      assert.equal(follow(a, hz, () => {}).landing, b.landing);
      endings.add(b.landing);
    }
    assert.equal(endings.size, 6);
  }
});

void test('a previous revision or a nonreactive performance retains its interrupted cartwheel in replay', () => {
  const launch = takeoff('farm', 15, 'standard');
  for (const from of [
    { ...launch, contentVersion: 6 },
    { ...launch, reactive: false },
  ]) {
    const saved = follow(
      from,
      15,
      singleRoll((s) => s.vy > 0 && s.y >= -100),
    );
    const final = replayFrame([from, saved], saved.time);
    assert.equal(final.landing, 'cartwheel');
    assert.equal(final.routine?.cleanFinish, false);
    assert.equal(final.impactRotation, saved.impactRotation);
  }
});

void test('all eighteen local flight challenges pay through normal inputs at 15 Hz on standard and one-flap rules', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    if (!isKitWorld(id)) continue;
    for (const rule of rules) {
      const s = follow(takeoff(id, 15, rule), 15, localTrick);
      const crash = new CrashWorld(s);
      try {
        until(crash, 2.1);
        const rewards = crash.drain().flatMap((e) => e.carnage?.special ?? []);
        assert.deepEqual(rewards, [SPECIALS[id].points], id + ' ' + rule);
      } finally {
        crash.dispose();
      }
    }
  }
});
