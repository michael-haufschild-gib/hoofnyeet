import type { PonyOutfit } from '../catalogue/cosmetics';
import type { GameEvent, GameState } from '../game-state';
import { replayEvent } from '../replay';

/** Both recording seconds and visual seconds are known for every indexed beat. */
export interface PlaybackEvent extends GameEvent {
  time: number;
  sceneTime: number;
}

/** Older incident headers can name a hat without specifying a pony. */
export interface Appearance {
  hat: PonyOutfit['hat'];
  ponyId?: PonyOutfit['ponyId'];
}

/** Inherit the latest change before a cut. Vintage headers can record a
 * hat without a pony and the wardrobe may change again after the cut. */
export function outfitBefore(
  frames: readonly GameState[],
  from: number,
  appearance?: Appearance | null,
): PonyOutfit | undefined {
  for (let i = from - 1; i >= 0; i--) {
    const outfit = frames[i]?.outfit;
    if (outfit) return outfit;
  }
  if (!appearance) return undefined;
  return { hat: appearance.hat, ponyId: appearance.ponyId ?? 'buttercup' };
}

/** Preserve identities except when filling a missing outfit in a vintage film. */
export function recordedFrames(
  frames: readonly GameState[],
  appearance?: Appearance | null,
  from = 0,
) {
  let outfit = outfitBefore(frames, from, appearance);
  let previous = -Infinity;
  const retained: GameState[] = [];
  for (let i = from; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame || !Number.isFinite(frame.time) || frame.time < previous)
      throw new Error('Invalid recording frame times');
    previous = frame.time;
    outfit = frame.outfit ?? outfit;
    retained.push(outfit && !frame.outfit ? { ...frame, outfit } : frame);
  }
  return retained;
}

function stamped(event: GameEvent): event is PlaybackEvent {
  return Number.isFinite(event.time) && Number.isFinite(event.sceneTime);
}

/** Skip beats with no recording timestamp. A stable sort keeps ties in input order. */
export function recordedEvents(
  events: readonly GameEvent[],
  frames: readonly GameState[],
  end: number,
) {
  const normalized: PlaybackEvent[] = [];
  for (const event of events) {
    if (event.time === undefined || event.time > end) continue;
    const beat = replayEvent(event, frames);
    if (stamped(beat)) normalized.push(beat);
  }
  return normalized.sort((a, b) => a.time - b.time);
}
