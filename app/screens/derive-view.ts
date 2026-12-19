import { jumpTarget } from '@/lib/game/simulation';
import { campaignStep } from '@/lib/game/campaign';
import {
  availableWorlds,
  attemptCleared,
  crowdProgress,
  dailyKey,
  objective,
  tourRecordKey,
  type RunState,
} from '@/lib/game/run';
import type { ViewState } from '@/lib/game/controller';

/** A shared Quick attempt is locked to the sender's world. */
function worldsFor(run: RunState | null) {
  return run ? availableWorlds(run) : [];
}

/** Include earlier held-input scores now that all daily players can hold. */
function dailyBestOf(view: ViewState) {
  const today = new Date().toISOString().slice(0, 10);
  const records = view.save.daily;
  const base = records[dailyKey(today)],
    held = records[dailyKey(today, true)];
  return held === undefined ? base : Math.max(base ?? 0, held);
}

/**
 * Everything the screens read that is a pure function of the view state.
 * Deriving it in one place keeps the page component free of the branching
 * these values would otherwise scatter through the markup.
 */
export function deriveView(view: ViewState) {
  const game = view.game;
  const run = view.run;
  const goal = run ? objective(run) : null;
  const tourKey = run ? tourRecordKey(run) : null;
  return {
    game,
    run,
    goal,
    home: view.screen === 'home',
    playing: view.screen === 'game',
    results: view.screen === 'results',
    crashing: game.phase === 'landing',
    air: game.phase === 'flight',
    replay: !!view.playback,
    route: run ? campaignStep(run) : null,
    worlds: worldsFor(run),
    jump: jumpTarget(game),
    build: run ? [...run.passives, run.ability] : [],
    contractClear:
      !!goal && attemptCleared(game, goal, crowdProgress(game).count),
    dailyBest: dailyBestOf(view),
    tourBest: tourKey ? (view.save.tourBests[tourKey] ?? 0) : 0,
  };
}

/** The shape `deriveView` returns, passed down to every screen. */
export type Derived = ReturnType<typeof deriveView>;
