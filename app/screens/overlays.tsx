import { bounceCue, runwayGoal } from '../arcade/skill-progress';
import type { Derived } from './derive-view';
import { feud, LocalCast } from '../tour/feud';
import { useEffect, useRef } from 'react';
import { HOME_TEAM } from '@/lib/game/catalogue/crew';
import { hasDeal } from '../quick/gear';
import { items, type RunState } from '@/lib/game/run';
import { relicArt, worldById, type WorldId } from '@/lib/game/content';
import { FriendArt, Sticker } from '../arcade/sticker';
import type { GameState } from '@/lib/game/simulation';

/** The same four pictures will be on the countdown. They can arrive
 * independently and never hold up the play button. */
function LoadingCast({ run, world }: { run: RunState | null; world: WorldId }) {
  if (hasDeal(run))
    return (
      <div className="loading-deal" aria-hidden="true">
        {items(run).map((id) => (
          <img key={id} src={relicArt(id)} width={58} height={58} alt="" />
        ))}
      </div>
    );
  return (
    <div className="loading-crew" aria-hidden="true">
      <Sticker name="carrot" />
      <FriendArt id={HOME_TEAM[world]} />
      <Sticker name="shoe" />
    </div>
  );
}

/** The load bar includes its own label only when embedded in the guide. */
export function CourseProgress({
  progress,
  guide = false,
}: {
  progress: number;
  guide?: boolean;
}) {
  return (
    <div className="loading-track">
      {guide && <span>Preparing course</span>}
      <progress aria-label="Course assets" max={1} value={progress} />
      <strong>{Math.round(progress * 100)}%</strong>
    </div>
  );
}

/** Asset-loading progress for a course. `progress` is a 0..1 fraction. */
export function CourseLoading({
  progress,
  world,
  run,
  guide,
  onBack,
}: {
  progress: number;
  run: RunState | null;
  world: WorldId;
  guide?: boolean;
  onBack: () => void;
}) {
  if (guide)
    return (
      <div className="course-loading" aria-hidden="true">
        {hasDeal(run) && <LoadingCast run={run} world={world} />}
      </div>
    );
  return (
    <output className="course-loading" aria-live="off">
      <div className="course-loading-card">
        <LoadingCast run={run} world={world} />
        <b>Preparing course</b>
        <span>{worldById(world).name}</span>
        <CourseProgress progress={progress} />
        <button className="text-button" onClick={onBack}>
          Back
        </button>
      </div>
    </output>
  );
}

/**
 * The recoverable-failure panel. A lost WebGL context is reported separately
 * from a game error because only the former is worth a full reload.
 */
export function ErrorPanel({
  error,
  graphicsLost,
  onRetry,
  onBack,
}: {
  error: string;
  graphicsLost: boolean;
  onRetry: () => void;
  onBack?: () => void;
}) {
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    retry.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="error-screen">
      <div className="error-panel" role="alert">
        <Sticker name="shoe" />
        <b>
          {graphicsLost
            ? 'The picture needs a moment.'
            : 'The horse needs a moment.'}
        </b>
        <p>
          {error ||
            'Your run is paused while the picture recovers. You can reload if it does not return.'}
        </p>
        <button
          ref={retry}
          className="start-button arcade-button"
          onClick={onRetry}
        >
          {graphicsLost ? 'RELOAD GAME' : 'TRY AGAIN'}
        </button>
        {onBack && (
          <button className="text-button" onClick={onBack}>
            Back
          </button>
        )}
      </div>
    </div>
  );
}

function crashLine(game: GameState, goal: Derived['goal']) {
  if (game.phase !== 'landing') return;
  if (game.failed) return game.failureReason;
  return (goal && bounceCue(game, goal)) ?? game.wreck?.caption;
}

function atTheStart(game: GameState) {
  return (
    game.phase === 'countdown' ||
    game.phase === 'runup' ||
    game.phase === 'approach' ||
    game.phase === 'compression'
  );
}

/** The same strip tees up the local joke on the track, leaves the
 * whole screen to the rider in flight and delivers it on impact. */
export function Ticker({
  game,
  showing,
  run,
  goal,
}: {
  game: GameState;
  showing: boolean;
  goal: Derived['goal'];
  run: RunState | null;
}) {
  const story = showing && atTheStart(game) ? feud(run, game.world) : undefined;
  const mission = run && run.contentVersion >= 10 ? goal : null;
  const caption = showing
    ? (story?.line ?? crashLine(game, mission))
    : undefined;
  return (
    <div
      className={`ticker ${caption ? 'has-commentary' : ''}`}
      data-start={story ? '' : undefined}
    >
      {story && <LocalCast world={game.world} rival={story.rival} />}
      <div className="play-caption" aria-live="polite" aria-atomic="true">
        {caption}
      </div>
      {story && goal && (
        <span className="runway-goal">{runwayGoal(game, goal)}</span>
      )}
    </div>
  );
}
