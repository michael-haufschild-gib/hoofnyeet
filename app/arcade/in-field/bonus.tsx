import {
  stampChase,
  stageStamp,
  type StampId,
} from '@/lib/game/catalogue/mastery';
import { CREW } from '@/lib/game/catalogue/crew';
import { signature } from '@/lib/game/equipment/second';
import type { GameState } from '@/lib/game/game-state';
import { attemptScore, type RunState, type objective } from '@/lib/game/run';

/** Use the existing green goal space from touchdown to the shoe. Only
 * a live event can add a stamp to the owner's book at settlement. */
export function bonusRound(
  game: GameState,
  run: RunState | null,
  stamps: readonly StampId[],
) {
  if (
    !run ||
    run.status !== 'playing' ||
    run.mode === 'quick' ||
    run.contentVersion < 10 ||
    !game.wreck?.show?.antics ||
    game.phase !== 'landing'
  )
    return;
  const card = stageStamp(run, game);
  const chase = stamps.includes(card.id) ? undefined : stampChase(card, game);
  return {
    chase,
    move: signature(game)?.ground ?? 'BOOST',
    points: attemptScore(game),
  };
}

type Bonus = NonNullable<ReturnType<typeof bonusRound>>;

function Prize({ bonus, boss }: { bonus: Bonus; boss: boolean }) {
  const { chase, move, points } = bonus;
  if (!chase || chase.kind === 'earned')
    return (
      <span className="skill-tally">
        {chase && boss && <b className="stamp-hit">Stamp pending</b>}
        <span>{points.toLocaleString('en-US')} pts</span>
      </span>
    );
  return (
    <span className="skill-tally">
      {boss && <span>Bonus stamp</span>}
      {chase.kind === 'boost' ? (
        <b>
          {move} {chase.label}
        </b>
      ) : (
        <b>{chase.label}</b>
      )}
    </span>
  );
}

/** Name only a guest who has actually appeared in the current pose. */
export function delivery(game: GameState, called: boolean, missed: boolean) {
  if (!called) return 'Riders auto-fire';
  if (missed) return '✓ Sent rider';
  const guest = game.wreck?.show?.lastCall?.friend;
  return guest ? '✓ Sent ' + CREW[guest].name : '✓ Sent';
}

/** Keep the win, last delivery and hit quota visible. Only the second
 * line changes jobs, from required thresholds to optional mayhem. */
export function AfterClear({
  bonus,
  game,
  goal,
}: {
  bonus: Bonus;
  game: GameState;
  goal: ReturnType<typeof objective>;
}) {
  const { boss, bossHits: hits } = goal;
  const guest = goal.crewSend ? delivery(game, true, false) : undefined;
  const chase = bonus.chase;
  return (
    <fieldset
      className="boss-progress skill-progress is-clear"
      aria-label={boss ? 'Boss objective' : 'Event objective'}
    >
      <span className="skill-tally">
        <b className="goal-met">✓ Clear</b>
        {boss && (
          <span>
            {hits}/{hits} {hits === 1 ? 'hit' : 'hits'}
          </span>
        )}
        {guest && <span className="goal-met">{guest}</span>}
        {!boss &&
          chase &&
          (chase.kind === 'earned' ? (
            <span className="stamp-hit">Stamp pending</span>
          ) : (
            <span>Bonus</span>
          ))}
      </span>
      <Prize bonus={bonus} boss={boss} />
    </fieldset>
  );
}
