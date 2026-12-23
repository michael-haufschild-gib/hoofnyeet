import { bankCue } from '@/lib/game/catalogue/encores/banking';
import { delivery } from './in-field/bonus';
import type { PadState } from './pad';
import { openBoarding, seatStatus, spinRescue } from '@/lib/game/crew/flight';
import { signature } from '@/lib/game/equipment/second';
import { Skull } from 'lucide-react';
import {
  completedSpin,
  crowdProgress,
  skillProgress,
} from '@/lib/game/catalogue/crowd-goals';
import type { GameState } from '@/lib/game/game-state';
import type { objective } from '@/lib/game/run';

type Goal = ReturnType<typeof objective>;

function requiresSpin(goal: Goal) {
  const kind = goal.skill?.kind;
  return kind === 'roll' || kind === 'catch-roll';
}

function airMove(game: GameState) {
  return signature(game)?.air ?? 'ROLL';
}

/** One short aim next to the local joke. The full tally lives in Pause. */
export function runwayGoal(game: GameState, goal: Goal) {
  const lesson = goal.skill;
  if (!lesson) return goal.distance + ' m';
  if (requiresSpin(goal)) {
    const air = airMove(game);
    return air + (lesson.kind === 'roll' ? ' ×1' : ' + RIDER');
  }
  return (goal.badges === 3 ? 'RIDER + ' : '') + 'BOUNCE ×' + lesson.need;
}

function missingSpin(game: GameState, goal: Goal) {
  return requiresSpin(goal) && !completedSpin(game);
}

function interruptedSpin(game: GameState) {
  return game.flipActive && openBoarding(game);
}

function missingPair(game: GameState) {
  if (game.crew?.team.length) return 'Finish one spin';
  if (completedSpin(game)) return 'Catch a rider in flight';
  return;
}

function nextSkill(game: GameState, goal: Goal) {
  const { done, count, need, label } = skillProgress(game, goal);
  if (done) {
    const crowd = crowdProgress(game, goal.badges);
    return !crowd.called && goal.crewSend ? 'Bounce to send a rider' : '';
  }
  if (goal.skill?.kind === 'perfect')
    return (
      need - count + ' more ' + (need - count === 1 ? 'bounce' : 'bounces')
    );
  if (goal.skill?.kind === 'catch-roll' && openBoarding(game))
    return missingPair(game) ?? label;
  return label;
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

// Leave the hit its own beat. A rolling wreck can run out of speed
// before the old 2.5 second delay, especially on a weak launch.
function ignoredBounce(w: NonNullable<GameState['wreck']>) {
  const bank = w.show?.bank;
  if (!bank?.untimed || w.show?.stomp || w.settled) return false;
  const since = w.time - Math.max(bank.last?.at ?? 0, w.bossHit?.at ?? 0);
  const delay = w.show?.rolling ? 0.9 : 2.5;
  return since >= delay && since <= delay + 2.2 && bankCue(bank, w.time)?.ready;
}

/** A heckle on the existing strip for a missing, currently playable bounce. */
export function bounceCue(game: GameState, goal: Goal) {
  const kind = goal.skill?.kind;
  if (kind !== 'bounce' && kind !== 'perfect') return;
  if (!game.wreck || !ignoredBounce(game.wreck)) return;
  const { count, need } = skillProgress(game, goal);
  if (count === need) return;
  if ((game.contentVersion ?? 0) >= 11)
    return 'BOUNCE ×' + (need - count) + '. LEFT LIFTS THAT ARSE!';
  return need - count === 2
    ? 'BOUNCE ×2. BOTH CHEEKS, PLEASE.'
    : 'BOUNCE ×1. THE FLOOR LIKES IT ROUGH.';
}

function needsRider(game: GameState, goal: Goal) {
  return (
    (goal.skill?.kind === 'catch-roll' || goal.badges === 3) &&
    !game.crew?.team.length
  );
}

function airTarget(rider: boolean, spin: boolean) {
  if (spin) return rider ? 'both' : 'spin';
  return rider ? 'rider' : undefined;
}

/** Next air action still needed by this event, even after a messy spin. */
export function airLesson(game: GameState, goal: Goal) {
  const seat = seatStatus(game);
  const catchNeeded = needsRider(game, goal);
  const spinNeeded = missingSpin(game, goal);
  const rescue = spinNeeded ? spinRescue(game) : undefined;
  if (rescue === 'wind' || rescue === 'lift') return rescue;
  if (seat === 'reserved' || (catchNeeded && seat === 'short')) return;
  return airTarget(catchNeeded, spinNeeded && rescue !== 'short');
}

const airGoals = {
  both: 'Goal · Spin + catch',
  rider: 'Goal · Catch a rider',
  spin: 'Goal · Spin once',
};

function goalHint(game: GameState, goal: Goal, aim: keyof typeof airGoals) {
  if (aim === 'rider' && missingSpin(game, goal)) return 'Rider only!';
  return airGoals[aim];
}

function offerLift(game: GameState, primary: PadState, secondary: PadState) {
  primary.hot = true;
  primary.detail = game.flipActive ? 'Save the spin!' : 'Lift to spin!';
  if (secondary.hot && secondary.friend) secondary.detail = 'Catch a rider';
}

/** The same live rescue takes priority on touch, mouse and keyboard.
 * Still offer a catch when a full revolution no longer fits. */
export function guideAir(
  game: GameState,
  goal: Goal | null | undefined,
  primary: PadState,
  secondary: PadState,
) {
  if (!goal || !openBoarding(game) || secondary.disabled) return;
  const aim = airLesson(game, goal);
  if (!aim) return;
  if (aim === 'lift') {
    offerLift(game, primary, secondary);
    return 'primary';
  }
  if (aim === 'wind') {
    secondary.hot = true;
    secondary.detail = 'Finish the spin!';
    return 'secondary';
  }
  if (!game.flipActive) secondary.detail = goalHint(game, goal, aim);
  if (aim !== 'spin' && secondary.hot && secondary.friend) return 'secondary';
  return;
}

function flightCue(game: GameState, goal: Goal) {
  const aim = airLesson(game, goal);
  const air = airMove(game);
  if (!aim) return;
  if (aim === 'spin')
    return interruptedSpin(game)
      ? air + ' earlier. The floor ate your spin.'
      : air + ' in flight. One spin sticks, even if you eat shit.';
  if (seatStatus(game) === 'missed') {
    return aim === 'both'
      ? air + ' early in flight. Spin once and steal a rider.'
      : air + ' early in flight. The floor got your rider first.';
  }
  if (aim === 'both')
    return air + ' in flight. Finish a spin and steal a rider.';
  return (game.contentVersion ?? 0) >= 10
    ? air + ' in flight to snag a rider. Even a wipeout counts.'
    : air + ' when the rider turns green. Even a wipeout counts.';
}

function bounceAdvice(game: GameState) {
  if (game.wreck?.show?.antics?.punches)
    return 'PUNCH turns back into BOUNCE. Keep pounding!';
  if ((game.contentVersion ?? 0) >= 11)
    return 'She hops solo. Tap BOUNCE for lift and points.';
  return 'Keep hitting BOUNCE. Every hit counts.';
}

function distanceAdvice(game: GameState) {
  const move = signature(game)?.ground ?? 'BOOST';
  if ((game.contentVersion ?? 0) >= 11)
    return 'Left lifts. Right adds gas or fires ' + move + ' for distance.';
  return 'BOUNCE then ' + move + ' for distance. Repeat until minced.';
}

/** First missing action for a live, untimed event. Keep verdicts and
 * unjudged runs in sync with the actions available in each phase. */
export function lessonAdvice(game: GameState, goal?: Goal | null) {
  if (!goal?.distance) return;
  const air = flightCue(game, goal);
  if (air) return air;
  if (goal.boss && game.bossHits < goal.bossHits)
    return 'BOUNCE to fling riders at the boss. We aim for the crotch.';
  if (nextSkill(game, goal)) return bounceAdvice(game);
  if (game.havoc < goal.havoc)
    return 'BOUNCE for havoc. Take the scenery with you.';
  if (game.distance < goal.distance) return distanceAdvice(game);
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
  return flightTask(game, air, kind === 'catch-roll');
}

function flightTask(game: GameState, air: string, paired: boolean) {
  const catchNeeded = paired && !game.crew?.team.length;
  const seat = catchNeeded && seatStatus(game);
  if (seat === 'short') return 'Rider out of reach';
  if (seat === 'missed') return 'Missed catch · Try ' + air + ' early';
  if (game.wreck && !catchNeeded && interruptedSpin(game))
    return 'Missed spin · Try ' + air + ' early';
  if (!game.wreck) return air + (catchNeeded ? ' + rider' : ' to spin');
  return (
    'Missed ' +
    (catchNeeded ? 'catch' : 'spin') +
    ' · Retry ' +
    air +
    ' in flight'
  );
}

function Catch({ game, caught }: { game: GameState; caught: boolean }) {
  if (caught) return <span className="goal-met">✓ Catch</span>;
  if (game.wreck) return <span>Missed catch</span>;
  if (seatStatus(game) === 'short') return <span>Rider out of reach</span>;
  const air = airMove(game);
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
