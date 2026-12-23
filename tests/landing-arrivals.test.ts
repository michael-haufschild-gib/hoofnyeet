import test from 'node:test';
import assert from 'node:assert/strict';
import { act, type LandingId } from '../lib/game/simulation';
import { campaignWorlds } from '../lib/game/campaign';
import { selectLanding } from '../lib/game/catalogue/landing-timeline';
import { takeoff, follow, singleRoll } from './support/landing';

void test('backward and double turns use the side that hits the ground, without rewinding an older crash', () => {
  const launch = takeoff('farm', 30, 'standard');
  const bail = follow(
    launch,
    30,
    singleRoll((s) => s.vy > 0 && s.y >= -18),
  );
  assert.equal(bail.flipActive, true);
  const cases: [number, LandingId][] = [
    [-31, 'sheep'],
    [-30, 'cartwheel'],
    [419, 'cartwheel'],
    [420, 'haystack'],
    [510, 'fence'],
    [600, 'sheep'],
    [690, 'cartwheel'],
  ];
  for (const [degrees, expected] of cases) {
    const pose = { ...bail, impactRotation: (degrees * Math.PI) / 180 };
    assert.equal(selectLanding(pose), expected, degrees + ' degrees');
    for (const contentVersion of [7, 8, 9])
      assert.equal(selectLanding({ ...pose, contentVersion }), 'cartwheel');
  }
});

void test('the same guided jump gets six shows across both Tour partners, regardless of session round', () => {
  const leap = follow(takeoff('farm', 30, 'standard', 'green'), 30, () => {});
  assert.ok((leap.launchSpan ?? 0) >= 270);
  const pair = campaignWorlds({ mode: 'tour', stage: 6, route: [] });
  for (const wings of [0, 1, 8]) {
    const shows = new Set<LandingId>();
    let stage = 0;
    for (const { id } of pair)
      for (let event = 0; event < 3; event++) {
        const attempt = {
          ...leap,
          world: id,
          seed: stage * 719,
          round: stage + 1,
          airAct: { wings },
        };
        const show = selectLanding(attempt);
        attempt.round += 19;
        assert.equal(selectLanding(attempt), show);
        shows.add(show);
        stage++;
      }
    assert.equal(shows.size, 6);
  }
  assert.equal(selectLanding({ ...leap, launchSpan: 269 }), 'dignified');
});

void test('repeating a timed takeoff without another press still buys six different endings', () => {
  for (const aim of ['green', 'centre'] as const) {
    const leap = follow(
      takeoff('farm', 30, 'standard', aim, ['spring'], 11),
      30,
      () => {},
    );
    const shows = new Set<LandingId>();
    for (let stage = 0; stage < 6; stage++)
      shows.add(selectLanding({ ...leap, seed: stage * 719 }));
    assert.equal(shows.size, 6);
    assert.equal(shows.has('dignified'), aim === 'centre');
    assert.equal(shows.has('accordion'), aim === 'green');
  }
});

void test('rapid blasts rotate through different feet-first disasters with and without beans', () => {
  for (const beans of [false, true]) {
    const kit = beans ? ['beans', 'dynamite'] : ['dynamite'];
    const launch = takeoff('vault', 30, 'standard', 'centre', kit);
    launch.ability = 'dynamite';
    let frame = 0;
    const bail = follow(launch, 30, (s) => {
      if (frame % 5 === 0) act(s, frame % 10 ? 'secondary' : 'primary');
      frame++;
    });
    assert.ok(bail.flips > 3);
    assert.equal((bail.routine?.counts.bean ?? 0) >= 3, beans);
    assert.equal(bail.routine?.elements.at(-1)?.clean, false);
    assert.ok(Math.abs(bail.impactRotation) < Math.PI / 6);
    const shows = [0, 1, 2].map((stage) => {
      const pose = { ...bail, seed: 23 + stage * 719, round: stage + 1 };
      for (const contentVersion of [7, 8, 9])
        assert.equal(
          selectLanding({ ...pose, contentVersion }),
          beans ? 'mud' : 'cartwheel',
        );
      return selectLanding(pose);
    });
    const expected = beans
      ? ['haystack', 'fence', 'mud']
      : ['sheep', 'haystack', 'cartwheel'];
    assert.deepEqual(shows, expected);
  }
});
