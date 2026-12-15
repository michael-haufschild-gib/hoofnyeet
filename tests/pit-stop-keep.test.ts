import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PitStop } from '../app/screens/pit-stop';
import { campaignStep } from '../lib/game/campaign';
import { relicById } from '../lib/game/content';
import {
  beginAttempt,
  items,
  newRun,
  nextStage,
  rerollHint,
  settleAttempt,
  takeRelic,
  type RunState,
} from '../lib/game/run';
import { defaultSave, readSave } from '../lib/game/storage';
import { menu } from './support/menu';

function pitStop(stage: number) {
  const run = newRun('tour', 127);
  for (let i = 0; i <= stage; i++) {
    assert.equal(beginAttempt(run), true);
    const points = {
      distance: 820,
      style: 1730,
      havoc: 2190,
      bossHits: 12,
      badges: 3,
      skill: 2,
      disaster: 'Downpour',
      failed: false,
    };
    assert.equal(settleAttempt(run, points, run.pool), true);
    if (i === stage) break;
    const perk = run.offers.find((id) => relicById(id).category !== 'active');
    if (!perk) assert.fail('No perk on seeded rack');
    assert.equal(takeRelic(run, perk, run.passives[0]), true);
    assert.equal(nextStage(run), true);
  }
  return run;
}

function markup(run: RunState) {
  const idle = () =>
    assert.fail('Rendering alone must not spend the free pick');
  return renderToStaticMarkup(
    createElement(PitStop, {
      run,
      route: campaignStep(run),
      build: items(run),
      ready: true,
      shopping: true,
      shopRef: { current: null },
      onChooseOffer: idle,
      onToggleShopping: idle,
      onInsurance: idle,
      onReroll: idle,
      onContinue: idle,
    }),
  );
}

void test('a full rack may keep the equipped four before spending the free offer, with a visible deck count', () => {
  const open = pitStop(0);
  assert.doesNotMatch(markup(open), /KEEP KIT|CONTINUE/);
  const full = pitStop(5);
  const view = markup(full);
  assert.match(view, /KEEP KIT/);
  assert.match(view, /Pick a perk/);
  assert.match(view, /skip this free pick/);
  assert.ok(view.includes(rerollHint(full)));
  const first = full.offers[0];
  if (!first) assert.fail('Missing rack');
  assert.equal(takeRelic(full, first, full.passives[0]), true);
  const claimed = markup(full);
  assert.match(claimed, /CONTINUE/);
  assert.doesNotMatch(claimed, /KEEP KIT/);
});

void test('only explicit Keep can leave a full shop unclaimed, and the unchanged build survives save and resume', async (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.run = pitStop(0);
  game.pitstop();
  await game.next(false, 'keep');
  assert.equal(game.screen, 'pitstop');
  assert.equal(game.run.rewardTaken, false);
  const full = pitStop(5);
  game.run = full;
  game.reroll();
  const before = { build: items(full), cash: full.salvage, score: full.score };
  await game.next();
  assert.equal(game.screen, 'pitstop');
  assert.equal(full.stage, 5);
  await game.next(true, 'keep');
  assert.equal(game.screen, 'briefing');
  const saved = readSave({
    getItem: () => JSON.stringify({ ...defaultSave(), run: game.save.run }),
  });
  assert.equal(saved.run?.stage, 6);
  game.home();
  game.run = null;
  game.save = saved;
  await game.resumeRun('tour');
  const run = game.snapshot().run;
  if (!run) assert.fail('Keep did not persist a playable tour');
  assert.equal(run.stage, 6);
  assert.equal(run.rerolls, 0);
  assert.equal(run.history.length, 6);
  assert.deepEqual(
    { build: items(run), cash: run.salvage, score: run.score },
    before,
  );
  assert.equal(run.world, 'moon');
});
