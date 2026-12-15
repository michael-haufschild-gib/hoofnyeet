import { Skull } from 'lucide-react';
import { crowdProgress, skillProgress } from '@/lib/game/catalogue/crowd-goals';
import type { GameState } from '@/lib/game/game-state';
import type { objective } from '@/lib/game/run';

type Goal = ReturnType<typeof objective>;

/** V8 automatic guest sends make a bounce a guaranteed volunteer if
 * the line is empty. The last act still requires a catch in the air. */
export function lessonTarget(goal: Goal) {
  const skill = goal.skill;
  if (!skill) return '';
  const catchFirst = goal.boss && goal.badges === 3 ? 'Catch + ' : '';
  if (skill.kind === 'perfect')
    return (
      catchFirst + skill.need + ' ' + (skill.need === 1 ? 'bounce' : 'bounces')
    );
  return skill.label;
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

function Counts({ game, goal }: { game: GameState; goal: Goal }) {
  const met = game.distance >= goal.distance;
  return (
    <span className="skill-tally">
      {goal.boss && (
        <>
          <Skull size={15} aria-hidden="true" />
          <span className={game.bossHits >= goal.bossHits ? 'goal-met' : ''}>
            {Math.min(game.bossHits, goal.bossHits)}/{goal.bossHits} hits
          </span>
          <span className={game.havoc >= goal.havoc ? 'goal-met' : ''}>
            {Math.min(game.havoc, goal.havoc)}/{goal.havoc} havoc
          </span>
        </>
      )}
      <span className={met ? 'goal-met' : ''}>
        {met ? '✓' : '↗'} {goal.distance} m
      </span>
    </span>
  );
}

function skillLabel(count: number, need: number, label: string, goal: Goal) {
  return goal.skill?.kind === 'perfect'
    ? count + '/' + need + (need === 1 ? ' bounce' : ' bounces')
    : label;
}

/** Only one named move per lesson. Bubble up the extra flight catch on the
 * final boss so that a perfect landing never seems to miss without reason. */
export function SkillProgress({
  game,
  goal,
  clear,
}: {
  game: GameState;
  goal: Goal;
  clear: boolean;
}) {
  const { done, count, need, label } = skillProgress(game, goal);
  const task = skillLabel(count, need, label, goal);
  const { called, caught } = crowdProgress(game, goal.badges);
  return (
    <fieldset
      className={'boss-progress skill-progress' + (clear ? ' is-clear' : '')}
      aria-label={goal.boss ? 'Boss objective' : 'Event objective'}
    >
      <Counts game={game} goal={goal} />
      <span className="skill-tally">
        {goal.badges === 3 && (
          <span className={caught ? 'goal-met' : ''}>
            {caught ? '✓ ' : ''}Catch
          </span>
        )}
        <b className={done ? 'goal-met' : ''}>
          {done ? '✓ ' : ''}
          {task}
        </b>
        {goal.crewSend && (
          <span className={called ? 'goal-met' : ''}>
            {called ? '✓ Sent' : 'Send rider'}
          </span>
        )}
      </span>
    </fieldset>
  );
}
