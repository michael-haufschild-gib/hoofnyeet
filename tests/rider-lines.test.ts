import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS } from '../lib/game/content';
import { HOME_TEAM } from '../lib/game/catalogue/crew';
import { riderVerdict } from '../lib/game/crash/comedy/riders';
import { curtainReview } from '../lib/game/crash/comedy/curtain';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { until } from './support/encore';

function play(seed: number, version: number) {
  const { wreck } = drop({ seed, version, catches: 6 });
  try {
    const result: { friend: string; line: string }[] = [];
    for (let tick = 0; tick < 120 * 18; tick++) {
      if (tick % 24 === 0) {
        wreck.action('primary');
        const { caption, show } = wreck.snapshot();
        if (show?.lastCall && show.calls > result.length) {
          result.push({ friend: show.lastCall.friend, line: caption });
        }
      }
      wreck.step(STEP);
      wreck.drain();
    }
    return result;
  } finally {
    wreck.dispose();
  }
}

void test('the host has a fresh punchline on all three stops and a different one when she gets flung back', async () => {
  await initPhysics();
  const dates = [0, 1, 2].map((i) => play(483741 + i * 719, 10));
  for (const lines of dates) {
    assert.equal(lines.length, 8);
    assert.equal(lines[0]?.friend, 'eggatha');
    assert.equal(lines[6]?.friend, 'eggatha');
    assert.match(lines[0]?.line ?? '', / \+300$/);
    assert.match(lines[1]?.line ?? '', / \+600$/);
  }
  const first = dates
    .flatMap((q) => [q[0], q[6]])
    .map((v) => v?.line.split(' +')[0]);
  assert.equal(new Set(first).size, 6, first.join(' '));
});

void test('earlier courses keep their original paid dance and bare delivery captions', async () => {
  await initPhysics();
  const old = play(483741, 9);
  assert.equal(old[0]?.line, 'SWING YOUR PARTNER! +300');
  assert.equal(old[6]?.line, 'WHO ORDERED THE OMELETTE?');
});

void test('three consecutive events and returning volunteers deliver fresh lines in every venue', () => {
  for (const { id } of WORLDS) {
    const friend = HOME_TEAM[id];
    for (let seed = 0; seed < 12; seed++) {
      const heard = new Set<string>();
      for (let n = 0; n < 3; n++) {
        const current = seed + 719 * n;
        for (const returning of [false, true])
          heard.add(riderVerdict(friend, current, returning));
        for (const part of ['gutSwing', 'haymakers', 'overpressure'] as const) {
          const line = curtainReview(part, current, id);
          assert.match(line, /^[A-Z].+[.!?]$/u);
          heard.add(line);
        }
      }
      assert.equal(heard.size, 15, id + ' seed ' + seed);
    }
  }
});

void test('a volunteer without a dance leaves the return tram on screen until the pinball call', async (t) => {
  await initPhysics();
  const { wreck } = drop({
    version: 10,
    seed: 117242,
    ability: 'honk',
    passives: ['teapot', 'tram'],
    world: 'clock',
    catches: 3,
    finale: 'billiards',
  });
  t.after(() => wreck.dispose());
  for (const time of [2.42, 3.6, 4.24]) {
    until(wreck, time);
    wreck.action('primary');
  }
  until(wreck, 8.04);
  const tram = wreck.snapshot();
  assert.match(tram.caption, /TERMINATES/);
  wreck.action('primary');
  const volunteer = wreck.snapshot();
  assert.equal(volunteer.show?.calls, 4);
  assert.equal(volunteer.show?.polka, tram.show?.polka);
  assert.equal(volunteer.caption, tram.caption);
  until(wreck, 9.1);
  assert.match(wreck.snapshot().caption, /THREE BOUNCES/);
});

void test('an extra rider cannot cut off a fourth paid swing or prevent the next volunteer', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 10, catches: 4 });
  t.after(() => wreck.dispose());
  for (const time of [2.42, 3.6, 4.24, 5.7]) {
    until(wreck, time);
    wreck.action('primary');
  }
  const paid = wreck.snapshot().caption;
  assert.match(paid, /\+1200$/);
  until(wreck, 6.04);
  wreck.action('primary');
  assert.equal(wreck.snapshot().show?.calls, 5);
  assert.equal(wreck.snapshot().caption, paid);
  until(wreck, 7.26);
  wreck.action('primary');
  assert.equal(wreck.snapshot().show?.calls, 6);
  assert.doesNotMatch(wreck.snapshot().caption, /\+1200$/);
});
