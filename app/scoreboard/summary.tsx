import { JUMP_MISSES } from '@/lib/game/catalogue/jump-miss';
import { LANDINGS, type GameState } from '@/lib/game/simulation';
import {
  objective,
  attemptScore,
  crowdProgress,
  type RunState,
} from '@/lib/game/run';
import type { campaignStep } from '@/lib/game/campaign';
import { afterLandingMetres, distanceLabel } from './distance';

type Route = ReturnType<typeof campaignStep> | null;
type Goal = ReturnType<typeof objective> | null;

/** The banner across the top: how the run ended, or how good the attempt was. */
function stampText(run: RunState, route: Route, newBest: boolean) {
  if (run.status === 'won' && run.mode !== 'quick') {
    return `${route?.campaign === 'grand' ? 'GRAND ' : ''}TOUR COMPLETE`;
  }
  if (run.status === 'lost') return 'OUT OF TRIES';
  if (run.status === 'briefing')
    return run.insurance === 1 ? '1 TRY LEFT' : run.insurance + ' TRIES LEFT';
  return newBest ? 'NEW BEST' : 'NICE YEET.';
}

/** A shared run compares its banked total to the link's original target. */
function ChallengeVerdict({ run }: { run: RunState }) {
  if (run.target === undefined) return null;
  const lead = run.score - run.target;
  const margin =
    Math.abs(lead).toLocaleString() +
    (Math.abs(lead) === 1 ? ' point' : ' points');
  const verdict =
    lead === 0
      ? 'Dead heat'
      : lead > 0
        ? 'Won by ' + margin
        : margin + ' behind';
  const settled = run.status === 'won' || run.status === 'lost';
  return (
    <p className="challenge-verdict">
      {settled ? verdict : 'Friend challenge'} · {run.score.toLocaleString()} /{' '}
      {run.target.toLocaleString()} pts
    </p>
  );
}

function scoreLabel(newQuickBest?: boolean, bestQuick?: number) {
  if (newQuickBest) return '★ Best points';
  return bestQuick ? 'Best ' + bestQuick.toLocaleString() + ' pts' : 'points';
}

/** The three headline numbers, plus the tour total outside quick play. */
function ResultStats({
  game,
  run,
  goal,
  newTourBest,
  newQuickBest,
  bestQuick,
}: {
  newQuickBest?: boolean;
  bestQuick?: number;
  game: GameState;
  run: RunState;
  goal: Goal;
  newTourBest: boolean;
}) {
  return (
    <div className="result-stats">
      <span>
        <b>{game.havoc}</b> havoc
        {goal?.boss && game.launched && !game.failed && ' / ' + goal.havoc}
      </span>
      <span>
        <b>{game.style}</b> style
      </span>
      {run.mode === 'quick' ? (
        <span
          aria-label="Attempt score"
          className={newQuickBest ? 'new-record' : undefined}
        >
          <b>{attemptScore(game).toLocaleString()}</b>
          {scoreLabel(newQuickBest, bestQuick)}
        </span>
      ) : (
        <span
          className={newTourBest ? 'new-tour-record' : ''}
          aria-label="Tour score"
        >
          <b>{run.score.toLocaleString()}</b>{' '}
          {newTourBest ? 'tour best' : 'banked'}
        </span>
      )}
    </div>
  );
}

/** Numbers from the attempt, plus the records available in its mode. */
export interface SummaryProps {
  game: GameState;
  run: RunState;
  route: Route;
  goal: Goal;
  newBest: boolean;
  newQuickBest?: boolean;
  bestQuick?: number;
  newTourBest: boolean;
}

function headline({ game, run, route, newBest, newQuickBest }: SummaryProps) {
  if (game.failed && run.mode === 'quick')
    return game.jumpMiss ? JUMP_MISSES[game.jumpMiss].label : 'FALSE START';
  if (newQuickBest && !newBest) return 'POINTS RECORD!';
  if (newBest && run.mode === 'quick') return 'NEW BEST DISTANCE';
  return stampText(run, route, newBest);
}

function ResultStamp(props: SummaryProps) {
  const { game, goal, newBest, newQuickBest } = props;
  return (
    <div className="result-heading">
      <div
        className={`result-stamp ${newBest || newQuickBest ? 'new-best' : ''}`}
      >
        {headline(props)}
      </div>
      {goal?.boss && game.launched && !game.failed && (
        <span>
          {game.bossHits}/{goal.bossHits} boss hits ·{' '}
          {goal.skill
            ? (game.wreck?.show?.bounces ?? 0) + ' bounces'
            : Math.min(crowdProgress(game).count, goal.badges) +
              '/' +
              goal.badges +
              ' badges'}
        </span>
      )}
    </div>
  );
}

function ResultMeasure({ game, goal }: { game: GameState; goal: Goal }) {
  if (game.failed) return <>No launch · distance frozen</>;
  const target = goal?.distance;
  const jump = game.flightDistance ?? game.distance;
  return (
    <>
      {distanceLabel(jump, target)} m jump +{' '}
      {afterLandingMetres(game).toFixed(1)} m
      {target ? ' · Goal ' + target + ' m' : ' after landing'}
    </>
  );
}

/** Attempt name, distance breakdown, points and the challenge verdict. */
export function ResultSummary(props: SummaryProps) {
  const { game, goal, newTourBest, run } = props;
  return (
    <>
      <ResultStamp {...props} />
      <h2>
        {game.failed
          ? game.jumpMiss
            ? JUMP_MISSES[game.jumpMiss].title
            : 'Premature yeet.'
          : LANDINGS[game.landing].name}
      </h2>
      <p className="result-measure">
        <ResultMeasure game={game} goal={goal} />
      </p>
      <div className="result-distance">
        {distanceLabel(game.distance, goal?.distance)}
        <span>m</span>
      </div>
      <ResultStats
        game={game}
        run={run}
        goal={goal}
        newTourBest={newTourBest}
        newQuickBest={props.newQuickBest}
        bestQuick={props.bestQuick}
      />
      <ChallengeVerdict run={run} />
    </>
  );
}
