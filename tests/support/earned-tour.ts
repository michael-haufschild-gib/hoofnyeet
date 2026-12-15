import type { Campaign } from '../../lib/game/campaign';
import {
  beginAttempt,
  newRun,
  nextStage,
  settleAttempt,
  takeRelic,
} from '../../lib/game/run';

/** A resumable pit stop with real world choices, offers, score and history. */
export function earnedTour(clears: number, campaign: Campaign = 'grand') {
  const run = newRun('tour', 71342, false, undefined, 'standard', campaign);
  for (let event = 0; event < clears; event++) {
    if (!beginAttempt(run)) throw Error('Could not enter event ' + event);
    settleAttempt(
      run,
      {
        distance: 650,
        style: 900,
        havoc: 1600,
        bossHits: 8,
        badges: 3,
        skill: 2,
        failed: false,
        disaster: 'Farm accounts',
      },
      run.pool,
    );
    if (event + 1 === clears) break;
    const relic = run.offers[0];
    if (relic) takeRelic(run, relic, run.passives[0]);
    if (!nextStage(run)) throw Error('Could not leave event ' + event);
  }
  return run;
}
