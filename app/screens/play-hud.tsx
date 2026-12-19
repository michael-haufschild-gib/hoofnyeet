import { RINGS } from '@/lib/game/catalogue/encores/banking';
import type { ViewState } from '@/lib/game/session/model';
import { Takeoff } from '../arcade/in-field/takeoff';
import { seatStatus } from '@/lib/game/crew/flight';
import { signature } from '@/lib/game/equipment/second';
import { hasDeal } from '../quick/gear';
import { QuickReveal } from '../quick/reveal';
import { FriendArt } from '../arcade/sticker';
import { SkillProgress } from '../arcade/skill-progress';
import { AfterClear, bonusRound } from '../arcade/in-field/bonus';
import { BossProgress } from '../arcade/crowd';
import { afterLandingMetres, distanceLabel } from '../scoreboard/distance';
import { StyleReadout } from '../performance';
import { relicArt, relicById } from '@/lib/game/content';
import type { GameState } from '@/lib/game/simulation';
import { attemptScore, objective, type RunState } from '@/lib/game/run';

type Goal = ReturnType<typeof objective> | null;

/** Lessons and bosses own their distance mark. The opening event keeps
 * its target here if a short flight still needs a bounce. */
function distanceTarget(game: GameState, goal: Goal, crashing: boolean) {
  if (!goal?.distance || goal.skill || goal.boss) return null;
  const cleared = game.distance >= goal.distance;
  if (crashing && (cleared || (game.contentVersion ?? 0) < 8)) return null;
  return (
    <span className={cleared ? 'target-cleared' : ''}>
      {cleared ? '✓' : '↗'} {goal.distance} m target
    </span>
  );
}

function distanceNote(
  game: GameState,
  crashing: boolean,
  best: number,
  goal: Goal,
) {
  const target = distanceTarget(game, goal, crashing);
  if (target) return target;
  if (!goal?.distance && best > 0 && (game.contentVersion ?? 0) >= 8) {
    const beat = game.distance > best;
    return (
      <span className={beat ? 'target-cleared' : ''}>
        {beat ? 'NEW BEST!' : 'Best ' + distanceLabel(best) + ' m'}
      </span>
    );
  }
  if (crashing)
    return <span>+{afterLandingMetres(game).toFixed(1)} m after landing</span>;
  return null;
}

/** Distance while airborne and after landing; speed and takeoff hits on the approach. */
function HudMetric({
  game,
  goal,
  crashing,
  best,
}: {
  game: GameState;
  goal: Goal;
  crashing: boolean;
  best: number;
}) {
  if (game.failed)
    return (
      <div className="hud-metric">
        <span>Missed jump</span>
        <strong>
          {distanceLabel(game.distance)}
          <small> m</small>
        </strong>
        <span>Distance frozen</span>
      </div>
    );
  if (!game.launched) return <Takeoff game={game} />;
  return (
    <div className="hud-metric">
      <span>
        {crashing && <span className="distance-prefix">Total </span>}
        {crashing ? 'distance' : 'Distance'}
      </span>
      <strong>
        {distanceLabel(game.distance, goal?.distance)}
        <small> m</small>
      </strong>
      {distanceNote(game, crashing, best, goal)}
    </div>
  );
}

/** Wording for the ability slot, which depends on whether it is still spendable. */
function abilityStatus(game: GameState, crashing: boolean) {
  const move = signature(game);
  if (move && !game.failed)
    return crashing ? move.crash : move.air + ' + ' + move.ground;
  return oldAbilityStatus(game, crashing);
}
function oldAbilityStatus(game: GameState, crashing: boolean) {
  if (!game.failed && (game.contentVersion ?? 0) >= 8)
    return crashing ? 'Fired on impact' : 'Fires on impact';
  if (!crashing) return 'Right control after landing';
  return game.wreck?.abilityReady ? 'Use the right control now' : 'Used';
}

/** The equipped ability, highlighted while it can still be spent. */
function AbilityHint({
  game,
  crashing,
}: {
  game: GameState;
  crashing: boolean;
}) {
  const ready = crashing && game.wreck?.abilityReady;
  return (
    <div
      className={`ability-hint ${ready ? 'is-ready' : ''}`}
      aria-label="Equipped ability"
    >
      <img src={relicArt(game.ability)} alt="" width={32} height={32} />
      <span>
        <b>{relicById(game.ability).name}</b>
        <small>{abilityStatus(game, crashing)}</small>
      </span>
    </div>
  );
}

function crewReadout(crashing: boolean, seats: number, calls = 0) {
  if (!crashing)
    return { label: 'Crew', count: seats, empty: 'Catch on green' };
  if (!seats && calls)
    return { label: 'Called', count: calls, empty: 'All in' };
  return { label: 'On call', count: seats, empty: 'On break' };
}

function flightSeats(game: GameState) {
  const seat = seatStatus(game);
  if (seat === 'short') return 'Out of reach';
  return seat === 'reserved' ? 'Seat saved!' : 'Trick to catch';
}

function seating(game: GameState, crew: NonNullable<GameState['crew']>) {
  const strike = game.wreck?.show;
  const seats = strike?.waiting ?? crew.team;
  const tally = crewReadout(!!strike, seats.length, strike?.calls);
  if (strike?.bank) tally.label = seats.length ? 'Riders' : 'Sent';
  if (!strike && (game.contentVersion ?? 0) >= 10)
    tally.empty = flightSeats(game);
  return { seats, tally };
}

function CrewStrip({ game }: { game: GameState }) {
  const crew = game.crew;
  if (!crew) return null;
  const { seats, tally } = seating(game, crew);
  return (
    <fieldset className="crew-strip" aria-label="Crash crew">
      <span>
        {tally.label} <b>{tally.count}</b>
      </span>
      <div className="signed-on">
        {seats.map(({ friend, stampede }) => (
          <span key={friend} className={stampede ? 'fever-seat' : ''}>
            <FriendArt id={friend} />
          </span>
        ))}
        {!seats.length && <small>{tally.empty}</small>}
      </div>
    </fieldset>
  );
}

function HavocReadout({ game }: { game: GameState }) {
  const bounces = game.wreck?.show?.bounces ?? 0;
  const perfect = game.wreck?.show?.perfect ?? 0;
  return (
    <fieldset className="havoc-readout" aria-label="Havoc score">
      <span>Havoc</span>
      <strong>{game.havoc.toLocaleString()}</strong>
      <small>
        {bounces} {bounces === 1 ? 'bounce' : 'bounces'}
        {perfect > 0 && (
          <>
            {' '}
            · {perfect}
            <span aria-hidden="true">★</span>
            <span className="sr-only"> perfect</span>
          </>
        )}
      </small>
    </fieldset>
  );
}

function Speed({ game, quick }: { game: ViewState['game']; quick: boolean }) {
  const show = game.wreck?.show;
  const count = show?.bounces ?? 0;
  const unit = count === 1 ? ' bounce' : ' bounces';
  const tally = quick ? count + '/' + RINGS.count + ' bounces' : count + unit;
  const velocity = game.wreck?.velocityX ?? game.vx;
  const speed = game.roadSpeed ?? Math.max(0, Math.round(velocity / 10));
  return (
    <fieldset className="havoc-readout sprint" aria-label="Current speed">
      <span>Speed</span>
      <strong>
        {speed}
        <small> m/s</small>
      </strong>
      {show?.antics ? (
        <small>{tally}</small>
      ) : (
        <small>
          {count}
          {unit} · {show?.perfect ?? 0}★
        </small>
      )}
    </fieldset>
  );
}

function Points({ game, best }: { game: GameState; best?: number }) {
  const score = attemptScore(game);
  const record = !!best && score > best;
  return (
    <fieldset
      className="havoc-readout quick-tally"
      aria-label="Quick Play score"
      data-record={record || undefined}
    >
      <span>Points</span>
      <strong>{score.toLocaleString()}</strong>
      <small>
        {record
          ? 'NEW BEST!'
          : best
            ? 'Best ' + best.toLocaleString()
            : '10 pts / m'}
      </small>
    </fieldset>
  );
}

function CountIn({ run, beat }: { run: RunState | null; beat: number }) {
  if (hasDeal(run)) return <QuickReveal run={run} beat={beat} />;
  return (
    <div className="countdown">
      <b key={beat}>{beat || 'GO!'}</b>
    </div>
  );
}

function readout(
  game: GameState,
  crashing: boolean,
  flags: ReturnType<typeof displayFlags>,
) {
  return flags.bouncing ? (
    <Speed game={game} quick={flags.sprint} />
  ) : crashing ? (
    <HavocReadout game={game} />
  ) : (
    <StyleReadout game={game} />
  );
}

function displayFlags(game: GameState, goal: Goal, run: RunState | null) {
  const bouncing = !!game.wreck?.show?.bank;
  return {
    boss: !!(game.boss && goal?.boss && !game.failed),
    bouncing,
    sprint: bouncing && run?.mode === 'quick',
    lesson: !!goal?.skill && !game.failed,
  };
}

function objectives(
  game: GameState,
  goal: Goal,
  { boss, lesson, bouncing }: ReturnType<typeof displayFlags>,
  clear: boolean,
  {
    run,
    stamps,
  }: { run: RunState | null; stamps: ViewState['save']['stamps'] },
) {
  if (!goal) return null;
  if (lesson) {
    const bonus = clear && bouncing ? bonusRound(game, run, stamps) : undefined;
    if (bonus) return <AfterClear bonus={bonus} game={game} goal={goal} />;
    return <SkillProgress game={game} goal={goal} clear={clear} />;
  }
  if (boss) return <BossProgress game={game} goal={goal} clear={clear} />;
  return null;
}

/** Only pay for the full scorecard when the player stops to read it. */
export function RunDetails({
  game,
  run,
  goal,
  best = 0,
  bestQuick,
  stamps,
  contractClear,
}: {
  game: ViewState['game'];
  run: RunState | null;
  goal: Goal;
  best?: number;
  bestQuick?: number;
  stamps: ViewState['save']['stamps'];
  contractClear: boolean;
}) {
  const crashing = game.phase === 'landing';
  const flags = displayFlags(game, goal, run);
  return (
    <section className="run-details" aria-label="Run so far">
      <HudMetric game={game} goal={goal} crashing={crashing} best={best} />
      {!game.jumpMiss && (
        <>
          {readout(game, crashing, flags)}
          {flags.sprint && <Points game={game} best={bestQuick} />}
          <CrewStrip game={game} />
          {!flags.bouncing && <AbilityHint game={game} crashing={crashing} />}
          {objectives(game, goal, flags, contractClear, { run, stamps })}
        </>
      )}
    </section>
  );
}

/** Keep the same tiny footprint from the start line to the sole. */
export function PlayHud({
  game,
  run,
  goal,
  replay,
  hudRef,
}: {
  game: GameState;
  run: RunState | null;
  goal: Goal;
  replay: boolean;
  hudRef: (node: HTMLDivElement | null) => void;
}) {
  return (
    <>
      <div className="hud" ref={hudRef}>
        {game.launched && !game.failed && (
          <strong className="metres">
            {distanceLabel(game.distance, goal?.distance)} <small>m</small>
          </strong>
        )}
        {replay && game.paused && game.wreck && (
          <span className="replay-havoc" aria-label="Havoc score">
            {game.havoc.toLocaleString()} havoc
          </span>
        )}
      </div>
      {game.phase === 'countdown' && !game.paused && (
        <CountIn run={replay ? null : run} beat={game.countdownBeat} />
      )}
    </>
  );
}
