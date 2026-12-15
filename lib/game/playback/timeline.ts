import type { GameEvent, GameState } from '../game-state';
import { indexAfterTime, REPLAY_TRAIL, replayFrame } from '../replay';
import {
  recordedFrames,
  recordedEvents,
  type Appearance,
  type PlaybackEvent,
} from './source';
import { incidentLandmarks, type PlaybackLandmark } from './landmarks';

export type { PlaybackEvent } from './source';
export type { PlaybackLandmark } from './landmarks';

/** Playback rates offered by the controls, in seconds of footage per real second. */
export const PLAYBACK_SPEEDS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.5, 2];

/** A little slow motion leaves room to see the first impact on a small screen. */
export const DEFAULT_PLAYBACK_SPEED = 0.75;

/**
 * A reusable index for one immutable incident. Frame times and event stamps
 * remain absolute. The playhead and its landmarks use seconds from the cut.
 */
export interface PlaybackTimeline {
  readonly start: number;
  readonly end: number;
  readonly duration: number;
  readonly frames: readonly GameState[];
  readonly events: readonly PlaybackEvent[];
  readonly landmarks: readonly PlaybackLandmark[];
  readonly exactTimes: ReadonlyMap<number, number>;
  readonly latestScene: readonly number[];
}

/**
 * Where to draw and resume sound. Progress is 0 through 1. nextEvent indexes
 * the timeline's events and skips every beat already included in this pose.
 */
export interface PlaybackPosition {
  time: number;
  at: number;
  duration: number;
  progress: number;
  nextEvent: number;
}

/**
 * Subtracting then restoring a fractional starting clock can place an exact
 * marker one floating point step before the action. Save only those outliers.
 */
function exactStamps(
  start: number,
  frames: readonly GameState[],
  events: readonly PlaybackEvent[],
) {
  const corrections = new Map<number, number>();
  for (const samples of [frames, events]) {
    for (const { time } of samples) {
      const offset = time - start;
      if (start + offset !== time) corrections.set(offset, time);
    }
  }
  return corrections;
}

/**
 * Index a completed recording once, independently of its saved duration.
 * Both empty and backwards frame sequences fail before playback can start.
 */
export function createTimeline(
  source: readonly GameState[],
  beats: readonly GameEvent[],
  appearance?: Appearance | null,
): PlaybackTimeline {
  const frames = recordedFrames(source, appearance);
  const first = frames[0],
    last = frames[frames.length - 1];
  if (!first || !last) throw new Error('No recorded frames');
  const start = first.time,
    end = last.time;
  const events = recordedEvents(beats, frames, end);
  let latest = -Infinity;
  const latestScene = events.map((beat) => {
    latest = Math.max(latest, beat.sceneTime);
    return latest;
  });
  return {
    start,
    end,
    duration: end - start,
    frames,
    events,
    landmarks: incidentLandmarks(frames, events, start),
    exactTimes: exactStamps(start, frames, events),
    latestScene,
  };
}

function within(duration: number, time: number) {
  return Number.isNaN(time) ? 0 : Math.max(0, Math.min(duration, time));
}

/** Convert elapsed seconds to a bounded recording clock and event resume index. */
export function replayPosition(
  timeline: PlaybackTimeline,
  elapsed: number,
): PlaybackPosition {
  const { duration, start, exactTimes } = timeline;
  const time = within(duration, elapsed);
  const at = exactTimes.get(time) ?? start + time;
  return {
    time,
    at,
    duration,
    progress: duration > 0 ? time / duration : 1,
    nextEvent: indexAfterTime(timeline.events, at),
  };
}

/**
 * Prefix maxima let the seek skip expired effects in logarithmic time even
 * if an old effect's explicit scene timestamp runs ahead of the next one.
 */
function firstLiving(
  latestScene: readonly number[],
  end: number,
  since: number,
) {
  let low = 0,
    high = end;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if ((latestScene[mid] ?? -Infinity) < since) low = mid + 1;
    else high = mid;
  }
  return low;
}

/**
 * Restore a still at any elapsed second. After resetting the renderer, feed
 * effects in order without sound, then draw the frame. Events on the exact
 * cut are included, future events on the same frozen scene clock are not.
 */
export function seekReplay(timeline: PlaybackTimeline, elapsed: number) {
  const cursor = replayPosition(timeline, elapsed);
  const frame = replayFrame(timeline.frames, cursor.at);
  const scene = frame.sceneTime ?? frame.time;
  const since = scene - REPLAY_TRAIL;
  const from = firstLiving(timeline.latestScene, cursor.nextEvent, since);
  const effects: PlaybackEvent[] = [];
  for (let i = from; i < cursor.nextEvent; i++) {
    const beat = timeline.events[i];
    if (beat && beat.sceneTime >= since && beat.sceneTime <= scene)
      effects.push(beat);
  }
  return { ...cursor, frame, effects };
}

/** Adjacent highlight in the given direction, or the corresponding film edge. */
export function landmarkTime(
  timeline: PlaybackTimeline,
  elapsed: number,
  direction: -1 | 1,
) {
  const time = within(timeline.duration, elapsed);
  if (direction === 1)
    return (
      timeline.landmarks.find((mark) => mark.time > time)?.time ??
      timeline.duration
    );
  let previous = 0;
  for (const mark of timeline.landmarks) {
    if (mark.time >= time) break;
    previous = mark.time;
  }
  return previous;
}

/** Advance by a real frame interval in seconds, limiting speed to 0.25× through 2×. */
export function advanceTime(
  timeline: PlaybackTimeline,
  elapsed: number,
  dt: number,
  speed = DEFAULT_PLAYBACK_SPEED,
) {
  const here = within(timeline.duration, elapsed);
  if (!(dt > 0)) return here;
  const rate = Number.isFinite(speed)
    ? Math.max(0.25, Math.min(2, speed))
    : DEFAULT_PLAYBACK_SPEED;
  return Math.min(timeline.duration, here + dt * rate);
}
