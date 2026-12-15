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
        <div className="loading-track">
          <progress aria-label="Course assets" max={1} value={progress} />
          <strong>{Math.round(progress * 100)}%</strong>
        </div>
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

/** The live commentary strip, which only carries text during a crash or replay. */
export function Ticker({
  game,
  showing,
}: {
  game: GameState;
  showing: boolean;
}) {
  return (
    <div className={`ticker ${showing ? 'has-commentary' : ''}`}>
      <div className="play-caption" aria-live="polite" aria-atomic="true">
        {showing
          ? game.failed
            ? game.failureReason
            : game.wreck?.caption
          : ''}
      </div>
    </div>
  );
}
