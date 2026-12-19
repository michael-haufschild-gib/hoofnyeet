import { LocalCast } from '../tour/feud';
import { Skull, Check } from 'lucide-react';
import { worldById } from '@/lib/game/content';
import { acceptsBounceTap } from '@/lib/game/catalogue/crowd-goals';
import { crowdProgress, type objective, type RunState } from '@/lib/game/run';
import type { GameState } from '@/lib/game/simulation';

type Goal = ReturnType<typeof objective>;

/** V8 automatic guest sends make a bounce a guaranteed volunteer if
 * the line is empty. The last act still requires a catch in the air. */
export function lessonTarget(goal: Goal) {
  if (!goal.boss || !goal.skill) return goal.skill?.label ?? '';
  const hits = goal.bossHits === 1 ? '1 hit' : goal.bossHits + ' hits';
  if (goal.badges === 3) return hits + ' · Catch a rider, BOUNCE twice';
  return hits + (goal.crewSend ? ' · BOUNCE fires a rider' : ' · BOUNCE once');
}

const tasks = {
  catch: 'catch a friend in flight',
  call: 'call your crew',
  bounce: 'bounce on beat',
};

/** Explain only missing actions, distinguishing alternatives from requirements. */
export function missingBadges(game: GameState, required: number) {
  const { remaining, missing } = crowdProgress(game, required);
  if (!remaining) return '';
  const options = missing.map((key) =>
    key === 'bounce' && required === 3
      ? 'tap BOUNCE after the kicks'
      : tasks[key],
  );
  const first = options[0] ?? '';
  const start = first.charAt(0).toUpperCase() + first.slice(1);
  if (remaining < missing.length) {
    if (remaining === 2) return 'Do any two — ' + options.join(', ');
    return [start, ...options.slice(1)].join(' or ');
  }
  if (remaining === 1) return start;
  const last = options.pop();
  return [start, ...options.slice(1)].join(', ') + ' and ' + last;
}

function Mission({ required }: { required: number }) {
  if (required === 3) return <>Catch, call and tap Bounce</>;
  return <>Pick {required} · Catch, call or bounce</>;
}

/** Warn about the next boss before a perk choice starts the next event. */
export function UpNext({ run, next }: { run: RunState; next: Goal }) {
  if (!next.boss) return null;
  return (
    <aside className="boss-alert" aria-label="Next boss">
      {run.contentVersion >= 10 ? (
        <LocalCast world={run.world} rival />
      ) : (
        <Skull />
      )}
      <span>
        Next up · {worldById(run.world).boss}
        <b>
          {next.skill ? lessonTarget(next) : <Mission required={next.badges} />}
        </b>
      </span>
    </aside>
  );
}

function BadgeTask({
  done,
  label,
  optional,
}: {
  done: boolean;
  label: string;
  optional: boolean;
}) {
  const state = optional ? 'task-optional' : '';
  return (
    <span className={done ? 'task-met' : state}>
      {done && <Check size={12} strokeWidth={4} />}
      {label}
      {done && <span className="sr-only"> complete</span>}
      {!done && optional && <span className="sr-only"> optional</span>}
    </span>
  );
}

/** Progress comes from the same flight and wreck receipts used at settlement. */
export function BossProgress({
  game,
  goal,
  clear,
}: {
  game: GameState;
  goal: Goal;
  clear: boolean;
}) {
  const status = crowdProgress(game, goal.badges);
  const distanceMet = game.distance >= goal.distance;
  const enough = status.remaining === 0;
  return (
    <fieldset
      className={'boss-progress' + (clear ? ' is-clear' : '')}
      aria-label="Boss objective"
    >
      {!game.launched && (
        <span className="boss-summary">
          <span>
            {goal.distance} m · {goal.bossHits} hits
          </span>
          <span>
            {goal.havoc} havoc · {goal.badges}{' '}
            {goal.badges === 1 ? 'badge' : 'badges'}
          </span>
        </span>
      )}
      <span className="boss-counts">
        <Skull size={15} />
        <span>
          <span className={game.bossHits >= goal.bossHits ? 'goal-met' : ''}>
            {game.bossHits}/{goal.bossHits} hits
          </span>
          {' · '}
          <span className={game.havoc >= goal.havoc ? 'goal-met' : ''}>
            {Math.min(game.havoc, goal.havoc)}/{goal.havoc} havoc
          </span>
          {' · '}
          <span className={distanceMet ? 'goal-met' : ''}>
            {distanceMet ? '✓' : '↗'} {goal.distance} m
            <span className="sr-only"> target{distanceMet && ' reached'}</span>
          </span>
        </span>
      </span>
      <div className="boss-tasks">
        <b className={enough ? 'goal-met' : ''}>
          {status.count}/{goal.badges}
          <span className="sr-only"> crowd badges</span>
        </b>
        <BadgeTask done={status.caught} label="Catch" optional={enough} />
        <BadgeTask done={status.called} label="Call" optional={enough} />
        <BadgeTask
          done={status.bounced}
          label={acceptsBounceTap(game) ? 'Tap Bounce' : 'Bounce'}
          optional={enough}
        />
      </div>
    </fieldset>
  );
}
