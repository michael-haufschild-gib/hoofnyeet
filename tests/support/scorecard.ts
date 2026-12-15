import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttemptResults } from '../../app/screens/attempt-results';
import { PlayHud } from '../../app/screens/play-hud';
import { campaignStep } from '../../lib/game/campaign';
import { boardingOrder, GATE, passGate } from '../../lib/game/catalogue/crew';
import { crashLineup } from '../../lib/game/catalogue/crash-show';
import {
  attemptCleared,
  crowdProgress,
  newRun,
  objective,
} from '../../lib/game/run';
import { createGame } from '../../lib/game/simulation';
/** A completed contract with exactly enough distance, boss hits and havoc. */
export function plate(stage: number, boarded = false, version = 7) {
  const run = newRun('tour', 71);
  run.stage = stage;
  run.contentVersion = version;
  run.status = 'briefing';
  const goal = objective(run);
  const game = createGame(4);
  game.contentVersion = version;
  game.phase = 'results';
  game.boss = goal.boss;
  game.launched = true;
  game.distance = goal.distance;
  game.flightDistance = goal.distance - 22;
  game.bossHits = goal.bossHits;
  game.havoc = goal.havoc;
  const queue = boardingOrder(game.world, run.seed);
  game.crew = boarded ? passGate(queue, GATE.first, true, 0.5) : queue;
  const show = crashLineup(game.crew);
  game.wreck = {
    bodies: [],
    time: 15,
    kicks: 0,
    show,
    abilityReady: false,
    abilityAge: 13,
    focusX: 50,
    focusY: -20,
    havoc: game.havoc,
    bossHits: game.bossHits,
    caption: '',
    flash: 0,
    synergy: '',
  };
  return { game, run, goal, show };
}

export type Attempt = ReturnType<typeof plate>;

function unexpectedAction() {
  throw new Error('A scorecard triggered a game action while rendering');
}

/** Render the real results markup with inert callbacks. */
export function results({ game, run, goal }: Attempt) {
  return renderToStaticMarkup(
    createElement(AttemptResults, {
      game,
      run,
      goal,
      route: campaignStep(run),
      pony: 'pistachio',
      notice: '',
      newHats: [],
      newStamps: [],
      onStamps: unexpectedAction,
      newTourBest: false,
      newBest: false,
      onWardrobe: unexpectedAction,
      onNext: unexpectedAction,
      onAgain: unexpectedAction,
      onSurprise: unexpectedAction,
      onRetry: unexpectedAction,
      onMic: unexpectedAction,
      onShare: unexpectedAction,
      onReplay: unexpectedAction,
    }),
  );
}

/** Inspect live contract text before the result replaces play. */
export function landing({ game, run, goal }: Attempt) {
  const state = { ...game, phase: 'landing' as const };
  return renderToStaticMarkup(
    createElement(PlayHud, {
      game: state,
      run,
      goal,
      speed: 1,
      hudRef: unexpectedAction,
      replay: false,
      crashing: true,
      contractClear: attemptCleared(state, goal, crowdProgress(state).count),
    }),
  );
}

/** Text including hidden screen-reader labels, with whitespace folded. */
export function words(markup: string) {
  return markup
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
