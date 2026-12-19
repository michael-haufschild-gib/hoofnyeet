import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttemptResults } from '../app/screens/attempt-results';
import { Briefing } from '../app/screens/briefing';
import { createGame } from '../lib/game/simulation';
import {
  newRun,
  objective,
  availableWorlds,
  type RunState,
} from '../lib/game/run';
import { campaignStep } from '../lib/game/campaign';

function noAction() {
  throw new Error('Static rendering must not act on this run');
}

function results(
  run: RunState,
  distance: number,
  havoc: number,
  bossHits: number,
) {
  const game = {
    ...createGame(),
    contentVersion: run.contentVersion,
    distance,
    havoc,
    bossHits,
    style: 79,
  };
  return renderToStaticMarkup(
    createElement(AttemptResults, {
      pony: 'buttercup',
      game,
      run,
      goal: objective(run),
      route: campaignStep(run),
      newBest: false,
      newTourBest: false,
      newHats: [],
      newGear: [],
      newStamps: [],
      onStamps: noAction,
      notice: '',
      onMic: noAction,
      onWardrobe: noAction,
      onNext: noAction,
      onKeep: noAction,
      onRetry: noAction,
      onAgain: noAction,
      onSurprise: noAction,
      onReplay: noAction,
      onShare: noAction,
    }),
  )
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

void test('the review only asks for boss requirements still missing after the attempt', () => {
  const run = newRun('tour', 85);
  run.contentVersion = 7; // Archived three-hit contract.
  run.stage = 2;
  run.status = 'briefing';
  const score = results(run, 520, 389, 3);
  assert.match(score, /11 more havoc/);
  assert.doesNotMatch(score, /Reach 240 m/);
  assert.doesNotMatch(score, /more boss hits/);
  const short = results(run, 231.9, 180, 2);
  assert.match(short, /1 more boss hit\b/);
  assert.match(short, /220 more havoc/);
  assert.match(short, /Reach 240 m/);
});

void test('a shared Quick run shows the score and tap rules both before and after a photo finish', () => {
  const run = newRun('quick', 12, true);
  run.world = 'moon';
  run.target = 3000;
  const briefing = renderToStaticMarkup(
    createElement(Briefing, {
      run,
      goal: objective(run),
      route: campaignStep(run),
      worlds: availableWorlds(run),
      ready: true,
      tourBest: 0,
      onSelectCampaign: noAction,
      onSwitchPair: noAction,
      onPlayWorld: noAction,
    }),
  );
  assert.match(briefing, /3,000/);
  assert.match(briefing, /Hold to run/);
  assert.doesNotMatch(briefing, /choose an upgrade/);
  assert.match(briefing, /Cheese Moon/);
  run.status = 'won';
  run.score = 3000;
  assert.match(results(run, 220, 721, 0), /Dead heat/);
  run.score = 3001;
  assert.match(results(run, 220, 722, 0), /Won by 1 point\b/);
  run.score = 2820;
  assert.match(results(run, 220, 541, 0), /180 points behind/);
});

void test('a defeated final boss still needs all three crowd actions and a failed verdict explains each one', () => {
  const run = newRun('tour', 1);
  run.contentVersion = 7; // Manual guest calls and bounce prompts.
  run.stage = 8;
  run.status = 'briefing';
  const text = results(run, 780, 1500, 12);
  assert.match(text, /Catch a friend/);
  assert.match(text, /call your crew/);
  assert.match(text, /tap BOUNCE after the kicks/);
  assert.doesNotMatch(text, /on beat/);
  assert.doesNotMatch(text, /more havoc/);
  assert.doesNotMatch(text, /more boss/);
});

void test('the current final boss asks for a catch and bounces without the archived call controls', () => {
  const run = newRun('tour', 1);
  run.stage = 8;
  const text = results(run, 780, 1500, objective(run).bossHits);
  assert.match(text, /Catch a rider in flight/);
  assert.match(text, /2 more bounces/);
  assert.doesNotMatch(text, /call your crew|more boss hits?|more havoc/i);
});

void test('Quick offers either a rematch or a different world with new toys, with no detour out of a live Tour', () => {
  const run = newRun('quick', 24);
  run.status = 'won';
  const after = results(run, 397, 520, 0);
  assert.match(after, /AGAIN Same world/);
  assert.match(after, /QUICK PLAY All new gear \+ world/);
  for (const mode of ['tour', 'daily'] as const) {
    const main = newRun(mode);
    for (const status of ['briefing', 'won', 'lost', 'pitstop'] as const) {
      main.status = status;
      assert.doesNotMatch(
        results(main, 240, 611, 2),
        /QUICK PLAY All new gear/,
      );
    }
  }
});
