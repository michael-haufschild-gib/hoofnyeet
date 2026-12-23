import type { GameSession } from './session-view';

/** Blend the four parts of one attempt into the visible loading bar. */
export function courseProgress(
  c: GameSession,
  preparation: NonNullable<GameSession['preparation']>,
  active: () => boolean,
  signal: AbortSignal,
) {
  const completion: [number, number, number, number] = [0, 0, 0, 0];
  let paint: number | undefined;
  const flush = () => {
    paint = undefined;
    if (active()) c.publish();
  };
  const progress = (part: number, value: number) => {
    if (!active()) return;
    completion[part] = value;
    const before = Math.round(100 * preparation.progress);
    preparation.progress =
      completion[0] * 0.48 +
      completion[1] * 0.38 +
      completion[2] * 0.04 +
      completion[3] * 0.1;
    // Cached files can finish in one turn. Keep exact progress available
    // for guide input, but copy the run at most once per visible change.
    if (
      paint !== undefined ||
      before === Math.round(100 * preparation.progress)
    )
      return;
    paint = requestAnimationFrame(flush);
  };
  // Back releases this attempt immediately. The shared renderer and physics
  // may still finish and be reused by the next launch.
  const cancelled = new Promise<void>((resolve) => {
    signal.addEventListener(
      'abort',
      () => {
        if (paint !== undefined) cancelAnimationFrame(paint);
        resolve();
      },
      { once: true },
    );
  });
  return { progress, cancelled };
}
