import { bankCue } from '@/lib/game/catalogue/encores/banking';
import { delivery } from './in-field/bonus';
import { signature } from '@/lib/game/equipment/second';
import { Skull } from 'lucide-react';
import { crowdProgress, skillProgress } from '@/lib/game/catalogue/crowd-goals';
import type { GameState } from '@/lib/game/game-state';
import type { objective } from '@/lib/game/run';

type Goal = ReturnType<typeof objective>;

/** V8 automatic guest sends make a bounce a guaranteed volunteer if
 * the line is empty. The last act still requires a catch in the air. */
export function lessonTarget(goal: Goal) {
  if (!goal.boss || !goal.skill) return goal.skill?.label ?? '';
  const hits = goal.bossHits === 1 ? '1 hit' : goal.bossHits + ' hits';
  if (goal.badges === 3) return hits + ' · Catch a rider, BOUNCE twice';
  return hits + (goal.crewSend ? ' · BOUNCE fires a rider' : ' · BOUNCE once');
}

/** One short aim next to the local joke. The full tally lives in Pause. */
export function runwayGoal(game: GameState, goal: Goal) {
  const lesson = goal.skill;
  if (!lesson) return goal.distance + ' m';
  if (lesson.kind === 'roll' || lesson.kind === 'catch-roll') {
    const air = signature(game)?.air ?? 'ROLL';
    return air + (lesson.kind === 'roll' ? ' ×1' : ' + RIDER');
  }
  return (goal.badges === 3 ? 'RIDER + ' : '') + 'BOUNCE ×' + lesson.need;
}

function nextSkill(game: GameState, goal: Goal) {
  const { done, count, need, label } = skillProgress(game, goal);
  if (!done) {
    if (goal.skill?.kind === 'perfect')
      return (
        need - count + ' more ' + (need - count === 1 ? 'bounce' : 'bounces')
      );
    return label;
  }
  const crowd = crowdProgress(game, goal.badges);
  if (!crowd.called && goal.crewSend) return 'Bounce to send a rider';
  return '';
}

/** Keep the one thing to practise next ahead of the other numbers. */
export function missingSkill(game: GameState, goal: Goal) {
  const needs = [];
  if (goal.badges === 3 && !game.crew?.team.length)
    needs.push('Catch a rider in flight');
  const skill = nextSkill(game, goal);
  if (skill) needs.push(skill);
  if (game.distance < goal.distance) needs.push(goal.distance + ' m');
  const hits = goal.bossHits - game.bossHits;
  if (hits > 0)
    needs.push(hits + ' more boss ' + (hits === 1 ? 'hit' : 'hits'));
  if (game.havoc < goal.havoc)
    needs.push(goal.havoc - game.havoc + ' more havoc');
  return needs.join(' · ');
}

// Leave the boss and the last paid hit a full beat before the heckle.
function ignoredBounce(w: NonNullable<GameState['wreck']>) {
  const bank = w.show?.bank;
  if (!bank?.untimed || w.show?.stomp || w.settled) return false;
  const since = w.time - Math.max(bank.last?.at ?? 0, w.bossHit?.at ?? 0);
  return since >= 2.5 && since <= 4.7 && bankCue(bank, w.time)?.ready;
}

/** A heckle on the existing strip for a missing, currently playable bounce. */
export function bounceCue(game: GameState, goal: Goal) {
  const kind = goal.skill?.kind;
  if (kind !== 'bounce' && kind !== 'perfect') return;
  if (!game.wreck || !ignoredBounce(game.wreck)) return;
  const { count, need } = skillProgress(game, goal);
  if (count === need) return;
  return need - count === 2
    ? 'BOUNCE ×2. BOTH CHEEKS, PLEASE.'
    : 'BOUNCE ×1. THE FLOOR LIKES IT ROUGH.';
}

/** Next air action still needed by this event, even after a messy spin. */
export function airLesson(game: GameState, goal: Goal) {
  if (
    game.phase === 'flight' &&
    game.crew &&
    game.crew.gate === game.crew.reserved
  )
    return;
  const kind = goal.skill?.kind;
  if ((kind === 'catch-roll' || goal.badges === 3) && !game.crew?.team.length)
    return 'rider';
  if (
    (kind === 'roll' || kind === 'catch-roll') &&
    !skillProgress(game, goal).done
  )
    return 'spin';
  return;
}

function flightCue(game: GameState, goal: Goal) {
  const aim = airLesson(game, goal);
  const air = signature(game)?.air ?? 'ROLL';
  if (aim === 'rider')
    return (game.contentVersion ?? 0) >= 10
      ? air + ' in flight to snag a rider. Even a wipeout counts.'
      : air + ' when the rider turns green. Even a wipeout counts.';
  if (aim) return air + ' in flight. One spin sticks, even if you eat shit.';
  return;
}

/** First missing action for a live, untimed event. Keep verdicts and
 * unjudged runs in sync with the two buttons the player actually has. */
export function lessonAdvice(game: GameState, goal?: Goal | null) {
  if (!goal?.distance) return;
  const air = flightCue(game, goal);
  if (air) return air;
  if (goal.boss && game.bossHits < goal.bossHits)
    return 'BOUNCE to fling riders at the boss. We aim for the crotch.';
  if (nextSkill(game, goal)) return 'Keep hitting BOUNCE. Every hit counts.';
  if (game.havoc < goal.havoc)
    return 'BOUNCE for havoc. Take the scenery with you.';
  if (game.distance < goal.distance) {
    const move = signature(game)?.ground ?? 'BOOST';
    return 'BOUNCE then ' + move + ' for distance. Repeat until minced.';
  }
  return;
}

function Counts({ game, goal }: { game: GameState; goal: Goal }) {
  const met = game.distance >= goal.distance;
  return (
    <span className="skill-tally">
      <span className={met ? 'goal-met' : ''}>
        {met ? '✓' : 'Goal'} {goal.distance} m
      </span>
      {goal.boss && (
        <>
          <Skull size={15} aria-hidden="true" />
          <span className={game.bossHits >= goal.bossHits ? 'goal-met' : ''}>
            {Math.min(game.bossHits, goal.bossHits)}/{goal.bossHits}{' '}
            {goal.bossHits === 1 ? 'hit' : 'hits'}
          </span>
          <span className={game.havoc >= goal.havoc ? 'goal-met' : ''}>
            {Math.min(game.havoc, goal.havoc)}/{goal.havoc} havoc
          </span>
        </>
      )}
    </span>
  );
}

function skillLabel(
  game: GameState,
  goal: Goal,
  progress: ReturnType<typeof skillProgress>,
) {
  const { count, need, label, done } = progress;
  const kind = goal.skill?.kind;
  if (kind === 'perfect')
    return count + '/' + need + (need === 1 ? ' bounce' : ' bounces');
  const air = signature(game)?.air;
  if (done || !air || kind === 'bounce') return label;
  if (!game.wreck) return air + (kind === 'roll' ? ' to spin' : ' + rider');
  const missed =
    kind === 'catch-roll' && !game.crew?.team.length ? 'catch' : 'spin';
  return 'Missed ' + missed + ' · Retry ' + air + ' in flight';
}

function Catch({ game, caught }: { game: GameState; caught: boolean }) {
  if (caught) return <span className="goal-met">✓ Catch</span>;
  if (game.wreck) return <span>Missed catch</span>;
  const air = signature(game)?.air ?? 'ROLL';
  return <b className="catch-first">{air} → Catch</b>;
}

/** Name the active move first. The last boss needs its rider in flight,
 * before two bounces fire the passengers on the ground. */
export function SkillProgress({
  game,
  goal,
  clear,
}: {
  game: GameState;
  goal: Goal;
  clear: boolean;
}) {
  const progress = skillProgress(game, goal);
  const { done } = progress;
  const task = skillLabel(game, goal, progress);
  const { called, caught } = crowdProgress(game, goal.badges);
  return (
    <fieldset
      className={'boss-progress skill-progress' + (clear ? ' is-clear' : '')}
      aria-label={goal.boss ? 'Boss objective' : 'Event objective'}
    >
      <span className="skill-tally">
        {goal.badges === 3 && <Catch game={game} caught={caught} />}
        <b className={done ? 'goal-met' : ''}>
          {done ? '✓ ' : ''}
          {task}
        </b>
        {goal.crewSend && (
          <span className={called ? 'goal-met' : ''}>
            {delivery(game, called, goal.badges === 3 && !caught)}
          </span>
        )}
      </span>
      <Counts game={game} goal={goal} />
    </fieldset>
  );
}
