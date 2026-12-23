import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTENT_VERSION, RELICS, SYNERGIES } from '../lib/game/content';
import {
  challengeUrl,
  newRun,
  offers,
  runFromChallenge,
} from '../lib/game/run';
import { readCheckpoint } from '../lib/game/session/read-checkpoint';
import { FREE_PERKS } from '../lib/game/catalogue/quick-play';

const kits = [
  {
    version: 7,
    seed: 3486618933,
    offers: [
      'helmet beans rubber',
      'pinball beans long',
      'ghostly tailwind beans',
      'aftershock beans acrobat',
    ],
  },
  {
    version: 8,
    seed: 2659093262,
    offers: [
      'long beans heavy',
      'ghost beans rubber',
      'ghost tailwind beans',
      'aftershock piano confetti',
    ],
  },
];

void test('borrowed inventory doubles without moving old catalogue indices', () => {
  assert.equal(CONTENT_VERSION, 11);
  assert.equal(new Set(RELICS.map((r) => r.id)).size, 60);
  assert.equal(RELICS.filter((r) => r.ability).length, 12);
  assert.equal(RELICS[29]?.id, 'dynamite');
  assert.equal(FREE_PERKS.length, 45);
  assert.equal(new Set(SYNERGIES.map((s) => s.id)).size, 24);
  for (const pair of SYNERGIES) {
    assert.equal(pair.items.length, 2);
    for (const id of pair.items) assert.ok(RELICS.some((r) => r.id === id));
  }
});

void test('daily links, resumes and rerolls retain their original 30-card sequences', () => {
  for (const kit of kits) {
    const original = newRun(
      'daily',
      undefined,
      false,
      '2026-12-15',
      'standard',
      'classic',
      kit.version,
    );
    const link = challengeUrl(original, 'https://example.org/');
    for (const run of [
      original,
      readCheckpoint(
        original,
        RELICS.map((r) => r.id),
      ),
      runFromChallenge(new URL(link).search),
    ]) {
      if (!run) assert.fail(link);
      assert.equal(run.contentVersion, kit.version);
      assert.equal(run.seed, kit.seed);
      assert.equal(run.pool.length, 30);
      for (const [stage, hand] of kit.offers.entries())
        assert.equal(offers({ ...run, stage }, []).join(' '), hand);
    }
  }
  assert.equal(newRun('daily').pool.length, 60);
});

void test('legacy tags cannot smuggle new equipment into a historic challenge', () => {
  for (const { version } of kits) {
    assert.equal(
      runFromChallenge('?seed=2&mode=tour&v=' + version + '&pool=1.2.3.4.30'),
      null,
    );
    assert.equal(
      runFromChallenge('?seed=2&mode=quick&v=' + version + '&deal=30'),
      null,
    );
    const run = newRun('tour', 2, false, '', 'standard', 'classic', version);
    assert.equal(readCheckpoint({ ...run, ability: 'dentures' }, []), null);
    assert.equal(readCheckpoint({ ...run, passives: ['molar'] }, []), null);
  }
  const setup = runFromChallenge('?seed=2&mode=quick&v=9&deal=30');
  assert.equal(setup?.ability, 'dentures');
});
