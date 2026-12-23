import { useEffect, useRef } from 'react';
import { preload } from 'react-dom';
import { HOME_TEAM } from '@/lib/game/catalogue/crew';
import { hasDeal } from '../quick/gear';
import { items, type RunState } from '@/lib/game/run';
import { relicArt, worldById, type WorldId } from '@/lib/game/content';
import { FriendArt, Sticker } from '../arcade/sticker';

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

function CourseProgress({ progress }: { progress: number }) {
  return (
    <div className="loading-track">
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
  // The same caps are nine-sliced by CSS. Let the main pictures and
  // physics go first, then overlap these small reads with GPU setup.
  if (progress >= 0.55) {
    for (const colour of ['blue', 'orange', 'gold'])
      if (colour !== 'gold' || (run?.contentVersion ?? 11) >= 11)
        preload('/arcade/pad-' + colour + '.webp', {
          as: 'image',
          fetchPriority: 'low',
        });
  }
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
    // Let an exiting dialog restore its trigger before focusing recovery.
    queueMicrotask(() => retry.current?.focus({ preventScroll: true }));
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
