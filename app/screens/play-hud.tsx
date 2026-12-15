import { signature } from '@/lib/game/equipment/second';
import { QuickReveal, hasDeal } from '../quick/gear';
import { FriendArt } from '../arcade/sticker';
import { SkillProgress } from '../arcade/skill-progress';
import { BossProgress } from '../arcade/crowd';
import { afterLandingMetres, distanceLabel } from '../scoreboard/distance';
import { StyleReadout } from '../performance';
import { relicArt, relicById } from '@/lib/game/content';
import type { GameState } from '@/lib/game/simulation';
import { attemptScore, objective, type RunState } from '@/lib/game/run';

type Goal = ReturnType<typeof objective> | null;

function distanceNote(
  game: GameState,
  crashing: boolean,
  best: number,
  target: number,
) {
  if (!target && best > 0 && (game.contentVersion ?? 0) >= 8) {
    const beat = game.distance > best;
    return (
      <span className={beat ? 'target-cleared' : ''}>
        {beat ? 'NEW BEST!' : 'Best ' + distanceLabel(best) + ' m'}
      </span>
    );
  }
  if (crashing)
    return (
      <span>
        +{afterLandingMetres(game).toFixed(1)} m
        <span className="metric-extra"> after landing</span>
      </span>
    );
  return null;
}

/** Distance while airborne and after landing; a speed meter before launch. */
function HudMetric({
  game,
  goal,
  crashing,
  speed,
  best,
}: {
  game: GameState;
  goal: Goal;
  crashing: boolean;
  speed: number;
  best: number;
}) {
  const target = goal?.distance ?? 0;
  const cleared = game.distance >= target;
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
  return (
    <div className={game.launched ? 'hud-metric' : 'hud-metric gallop-meter'}>
      {game.launched ? (
        <>
          <span>{crashing ? 'Total distance' : 'Distance'}</span>
          <strong>
            {distanceLabel(game.distance, target)}
            <small> m</small>
          </strong>
          {distanceNote(game, crashing, best, target)}
        </>
      ) : (
        <>
          <span>
            Speed <b>{Math.round(speed * 100)}%</b>
          </span>
          <meter
            className="speed-track"
            aria-label="Speed"
            value={Math.round(speed * 100)}
            min={0}
            max={100}
          />
        </>
      )}
      {game.launched && !crashing && target > 0 && !goal?.boss && (
        <span className={cleared ? 'target-cleared' : ''}>
          {cleared ? '✓' : '↗'} {target} m target
        </span>
      )}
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

function CrewStrip({ game }: { game: GameState }) {
  const crew = game.crew;
  if (!crew) return null;
  const strike = game.wreck?.show;
  const seats = strike?.waiting ?? crew.team;
  const tally = crewReadout(!!strike, seats.length, strike?.calls);
  if (strike?.bank) tally.label = seats.length ? 'Riders' : 'Sent';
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

function Speed({ game }: { game: GameState }) {
  const show = game.wreck?.show;
  const velocity = game.wreck?.velocityX ?? game.vx;
  const speed = Math.max(0, Math.round(velocity / 10));
  return (
    <fieldset className="havoc-readout sprint" aria-label="Current speed">
      <span>Speed</span>
      <strong>
        {speed}
        <small> m/s</small>
      </strong>
      <small>
        {show?.bounces ?? 0}
        <span className="metric-extra">
          {show?.bounces === 1 ? ' bounce' : ' bounces'}
        </span>{' '}
        · {show?.perfect ?? 0}★
      </small>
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

function readout(game: GameState, crashing: boolean, bouncing: boolean) {
  return bouncing ? (
    <Speed game={game} />
  ) : crashing ? (
    <HavocReadout game={game} />
  ) : (
    <StyleReadout game={game} />
  );
}

function bossPreview(game: GameState, boss: boolean) {
  return boss && !game.launched ? 'boss' : undefined;
}

function displayFlags(
  game: GameState,
  goal: Goal,
  run: RunState | null,
  replay: boolean,
) {
  const boss = !!(game.boss && goal?.boss && !game.failed);
  // When reviewing a run, the havoc total and gold count are useful at
  // the frozen last frame. Speed matters while the player can still boost.
  const bouncing = !replay && !!game.wreck?.show?.bank;
  const sprint = bouncing && run?.mode === 'quick';
  const lesson = !!goal?.skill && !game.failed;
  const hint = game.phase !== 'title' && !replay && !bouncing;
  const countIn = game.phase === 'countdown' && !game.paused;
  return { boss, bouncing, sprint, lesson, hint, countIn };
}

function objectives(
  game: GameState,
  goal: Goal,
  boss: boolean,
  lesson: boolean,
  clear: boolean,
) {
  if (!goal) return null;
  if (lesson) return <SkillProgress game={game} goal={goal} clear={clear} />;
  if (boss) return <BossProgress game={game} goal={goal} clear={clear} />;
  return null;
}

/** The in-play overlay: readouts, the countdown and the replay exit. */
export function PlayHud({
  game,
  run,
  goal,
  speed,
  crashing,
  replay,
  best = 0,
  bestQuick,
  contractClear,
  hudRef,
}: {
  game: GameState;
  run: RunState | null;
  goal: Goal;
  speed: number;
  crashing: boolean;
  replay: boolean;
  best?: number;
  bestQuick?: number;
  contractClear: boolean;
  hudRef: (node: HTMLDivElement | null) => void;
}) {
  if (game.jumpMiss)
    return (
      <div className="hud" ref={hudRef}>
        <HudMetric
          game={game}
          goal={goal}
          crashing={crashing}
          speed={speed}
          best={best}
        />
      </div>
    );
  const { boss, bouncing, sprint, lesson, hint, countIn } = displayFlags(
    game,
    goal,
    run,
    replay,
  );
  return (
    <>
      <div
        className={game.launched ? 'hud aloft' : 'hud'}
        data-bounce={bouncing || undefined}
        data-sprint={sprint || undefined}
        data-lesson={lesson || undefined}
        data-preview={bossPreview(game, boss)}
        ref={hudRef}
      >
        <HudMetric
          game={game}
          goal={goal}
          crashing={crashing}
          speed={speed}
          best={best}
        />
        {readout(game, crashing, bouncing)}
        {sprint && <Points game={game} best={bestQuick} />}
        <CrewStrip game={game} />
        {hint && <AbilityHint game={game} crashing={crashing} />}
        {objectives(game, goal, boss, lesson, contractClear)}
      </div>
      {countIn && (
        <CountIn run={replay ? null : run} beat={game.countdownBeat} />
      )}
    </>
  );
}
