import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChickenRun } from '../app/screens/rehearsal';
import { juryAdvice } from '../app/scoreboard/geese';
import { MOVES } from '../lib/game/equipment/second';
import type { Verdict } from '../lib/game/acts/jury';
import { RELICS } from '../lib/game/catalogue/relics';
import { createGame } from '../lib/game/simulation';
import { defaultSave } from '../lib/game/storage';
import { words } from './support/scorecard';

function guide(ability: string, contentVersion = 10, passives: string[] = []) {
  return words(
    renderToStaticMarkup(
      createElement(ChickenRun, {
        save: defaultSave(),
        assisted: true,
        keyboard: {
          choose: () => assert.fail('Showing a guide cannot choose a key'),
        },
        contentVersion,
        kit: { ability, passives },
      }),
    ),
  );
}

void test('each real kit teaches the same two positions through takeoff, riders and wreck', () => {
  for (const relic of RELICS) {
    if (!relic.ability) continue;
    const line = guide(relic.id);
    const { air, ground } = MOVES[relic.ability];
    assert.match(line, /BUCK.*speed.*BITE.*lift/);
    assert.ok(line.includes(air + ' for riders'), line);
    assert.ok(line.includes(ground + ' for speed'), line);
    assert.match(line, /FLAP.*SPIT.*HONK.*BOUNCE.*charge/);
    assert.doesNotMatch(line, /Roll to recruit|on green|gold|timing/);
  }
});

void test('an assisted first thumb can tap to start or hold to keep running', () => {
  const line = guide('ghost');
  assert.match(line, /Jump any time ← \/ A or left click Tap left/);
  assert.match(line, /Tap or hold Run → \/ D or right click Hold right/);
  assert.doesNotMatch(line, /Hold left|Tap right/);
});

void test('a bean-loaded pony explains the actual wing move', () => {
  const line = guide('ghost', 10, ['beans']);
  assert.match(line, /FART BOOST.*SPIT.*HONK.*PHASE/);
  assert.doesNotMatch(line, /FLAP/);
});

void test('the older chicken still explains the green launch and original air controls', () => {
  for (const version of [7, 8, 9]) {
    const line = guide('ghost', version);
    assert.match(line, /Jump on green.*Tap left.*Flap for lift/);
    assert.match(line, /Hold to run.*Hold right.*Roll to recruit/);
    assert.doesNotMatch(line, /BUCK|BITE|PHASE/);
  }
});

const verdict: Verdict = {
  marks: [9.4, 8.7, 9],
  rolls: 8,
  riders: 4,
  wings: 9,
  farts: 17,
  punches: 14,
  bounces: 10,
  switches: 36,
  paid: 1355,
  at: [10, 14, 18],
  hungry: 0,
};
const game = createGame();
game.reactive = true;
game.ability = 'ghost';
const keys = { primary: 'Press Q', secondary: 'Press V' };

void test('a filthy run gets a tally and an action specific to the weak side', () => {
  const advice = juryAdvice(game, verdict);
  assert.match(advice, /Filth.*17 farts.*Tap left midair/i);
  const next = juryAdvice(game, { ...verdict, farts: 14, wings: 10 });
  assert.notEqual(next.replace(/\d+/g, ''), advice.replace(/\d+/g, ''));
  assert.match(next, /14 farts/);
  const quiet = juryAdvice(game, {
    ...verdict,
    marks: [9, 0, 8],
    wings: 0,
    farts: 0,
  });
  assert.match(quiet, /Tap left midair/);
  assert.doesNotMatch(quiet, /0 farts|Left in the air/);
  const fart = juryAdvice(game, { ...verdict, wings: 12, farts: 1 }, keys);
  assert.match(fart, /Press V.*FART/);
  const spent = { ...verdict, farts: 0 };
  assert.match(
    juryAdvice(game, spent, keys),
    /Press V again after HAUNT.*FART/,
  );
  assert.match(
    juryAdvice({ ...game, ability: 'spring' }, spent),
    /Tap right again after POGO.*FART/,
  );
  assert.match(
    juryAdvice(game, { ...spent, bounces: 0 }),
    /Tap right on dirt to FART/,
  );
});

void test('a Wreck dare distinguishes unpaid swaps from room to improve', () => {
  const busy: Verdict = {
    ...verdict,
    marks: [8.6, 9.2, 7.7],
    bounces: 7,
    punches: 16,
    switches: 53,
  };
  const next = juryAdvice(game, busy);
  assert.match(next, /7\/10 bounces.*Tap left/);
  assert.doesNotMatch(next, /PUNCH|swap/i);
  const oneHand = { ...busy, switches: 6, bounces: 9 };
  assert.match(
    juryAdvice(game, oneHand, keys),
    /6\/14 swaps.*Press Q.*Press V/,
  );
  const noPunch = { ...busy, bounces: 4, punches: 0 };
  assert.match(
    juryAdvice(game, noPunch, keys),
    /Press Q again after BOUNCE.*PUNCH/,
  );
});

void test('near tens name the shortfall in the same moves the jury pays for', () => {
  const close = (extra: Partial<Verdict>) =>
    juryAdvice(game, { ...verdict, ...extra }, keys);
  assert.match(
    close({ marks: [10, 10, 9.8], punches: 22 }),
    /2 punches shy of 10.*Press Q/,
  );
  assert.match(
    close({ marks: [9.7, 10, 10], rolls: 9 }),
    /1 spin shy of 10.*Press V.*PHASE/,
  );
  assert.match(
    close({ marks: [10, 9.8, 10], wings: 22, farts: 15 }),
    /2 farts shy of 10.*Press V/,
  );
  assert.match(
    close({ marks: [10, 9, 9.8], wings: 20, farts: 9 }),
    /9 farts.*Press V/,
  );
});

void test('keyboard and mouse advice follow actual bindings for all three judges', () => {
  const spin = { ...verdict, marks: [0, 7, 8] as const, rolls: 0, riders: 0 };
  assert.match(juryAdvice(game, spin, keys), /Spin.*Press V.*PHASE/);
  assert.match(juryAdvice(game, verdict, keys), /Filth.*Press Q midair/);
  const wreck = { ...verdict, marks: [5, 5, 0] as const, bounces: 0 };
  assert.match(juryAdvice(game, wreck, keys), /Wreck.*Press Q.*BOUNCE/);
  const mouse = { primary: 'Click left', secondary: 'Click right' };
  assert.match(juryAdvice(game, wreck, mouse), /Click left.*BOUNCE/);
  assert.match(juryAdvice(game, spin, mouse), /Click right.*PHASE/);
  const high = juryAdvice(game, { ...verdict, marks: [10, 10, 10] }, mouse);
  assert.match(high, /Three tens/);
  assert.doesNotMatch(high, /click|tap|press/i);
});
