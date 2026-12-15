import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveView } from '../app/screens/derive-view';
import {
  availableWorlds,
  beginAttempt,
  challengeUrl,
  newRun,
  nextStage,
  runFromChallenge,
  settleAttempt,
  takeRelic,
  type RunState,
} from '../lib/game/run';
import { checkpoint } from '../lib/game/session/checkpoints';
import { startChallengeLink } from '../lib/game/session/session-progress';
import { defaultSave, readSave } from '../lib/game/storage';
import { menu } from './support/menu';

function friend(mode: 'tour' | 'daily') {
  const original = newRun(
    mode,
    mode === 'tour' ? 191 : undefined,
    false,
    '2026-12-15',
  );
  const query = new URL(challengeUrl(original, 'https://hoof.test')).search;
  const run = runFromChallenge(query);
  if (!run) assert.fail('Missing linked run');
  assert.equal(run.target, 0);
  return { run, query };
}

const result = {
  distance: 720,
  style: 1650,
  havoc: 1200,
  failed: false,
  bossHits: 8,
  badges: 3,
  skill: 2,
  disaster: 'Roundabout',
};

function moveOn(run: RunState) {
  assert.equal(settleAttempt(run, result, run.pool), true);
  const card = run.offers[0];
  if (!card) assert.fail('No pass for the next stop');
  assert.equal(takeRelic(run, card, run.passives[0]), true);
  assert.equal(nextStage(run), true);
}

function reopen(run: RunState, query: string) {
  const save = defaultSave();
  checkpoint(save, run);
  const { game, screens } = menu();
  try {
    game.save = readSave({ getItem: () => JSON.stringify(save) });
    startChallengeLink(game, query);
    game.publish();
    const latest = screens.at(-1);
    if (!latest?.run) assert.fail('Missing briefing');
    assert.equal(latest.screen, 'briefing');
    const worlds = deriveView(latest).worlds.map((w) => w.id);
    return { run: latest.run, worlds };
  } finally {
    game.dispose();
  }
}

void test('returning to a friend’s Daily or Classic Tour mid-leg keeps the chosen stop through the boss', () => {
  const modes: ('daily' | 'tour')[] = ['daily', 'tour'];
  for (const mode of modes) {
    const { run, query } = friend(mode);
    assert.equal(beginAttempt(run, 'candy'), true);
    moveOn(run);
    assert.equal(beginAttempt(run, 'candy'), true);
    const second = reopen(run, query);
    assert.deepEqual(second.worlds, ['candy']);
    assert.equal(beginAttempt(second.run, 'farm'), false);
    assert.equal(beginAttempt(second.run), true);
    moveOn(second.run);
    const boss = reopen(second.run, query);
    assert.deepEqual(boss.worlds, ['candy']);
    assert.equal(beginAttempt(boss.run), true);
    moveOn(boss.run);
    assert.deepEqual(boss.run.route, ['candy', 'candy', 'candy']);
    const next = reopen(boss.run, query);
    assert.deepEqual(next.worlds, ['carnival', 'office']);
    assert.equal(beginAttempt(next.run, 'office'), true);
  }
});

void test('a linked first-event retry keeps its course, while a fresh briefing offers both levels', () => {
  const { run, query } = friend('daily');
  assert.equal(availableWorlds(run).length, 2);
  assert.equal(beginAttempt(run, 'farm'), true);
  assert.equal(
    settleAttempt(run, { ...result, failed: true, distance: 0 }, run.pool),
    true,
  );
  const retry = reopen(run, query);
  assert.equal(retry.run.insurance, 2);
  assert.deepEqual(retry.worlds, ['farm']);
  assert.equal(beginAttempt(retry.run, 'candy'), false);
  assert.equal(beginAttempt(retry.run, 'farm'), true);
});
