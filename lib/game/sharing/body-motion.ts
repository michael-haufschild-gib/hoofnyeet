import { finiteValue, isRecord } from '../data/records';
import type { BodyPose } from '../catalogue/wreck';
import type { GameState } from '../game-state';
import type { Recording } from '../session/model';

// IndexedDB serializes each field name of each body on the main thread.
// Store the paint once per change. Keep coordinates as doubles to preserve
// rotations, signed zero and the tiny subnormal numbers Rapier uses as ids.
interface Motion {
  version: 1;
  parts: BodyPose[];
  stream: Float64Array;
  ends: Uint32Array;
}

const STRIDE = 4;
const damaged = 'This incident has an unreadable motion track.';

function samePart(a: BodyPose, b: BodyPose) {
  return (
    a.part === b.part &&
    a.w === b.w &&
    a.h === b.h &&
    a.tint === b.tint &&
    a.alpha === b.alpha &&
    a.boss === b.boss &&
    a.injury === b.injury &&
    a.charred === b.charred &&
    a.arriving === b.arriving &&
    'injury' in a === 'injury' in b &&
    'charred' in a === 'charred' in b &&
    'arriving' in a === 'arriving' in b
  );
}

/** Keep the most recent paint for each handle, including after a body
 * changes shape, ignites, lands or loses a hat.
 */
function partNumber(
  body: BodyPose,
  parts: BodyPose[],
  latest: Map<number, number>,
) {
  const at = latest.get(body.id);
  if (at !== undefined) {
    const previous = parts[at];
    if (previous && samePart(previous, body)) return at;
  }
  const next = parts.length;
  parts.push(body);
  latest.set(body.id, next);
  return next;
}

function track(frames: GameState[]): Motion {
  const ends = new Uint32Array(frames.length);
  let size = 0;
  frames.forEach((frame, index) => {
    size += frame.wreck?.bodies.length ?? 0;
    ends[index] = size;
  });
  return {
    version: 1,
    ends,
    stream: new Float64Array(size * STRIDE),
    parts: [],
  };
}

/** Strip only the repeated pose objects from the stored copy. The renderer,
 * timeline and an already running replay retain their own ordinary frames.
 */
export function captureMotion(recording: Recording): {
  recording: Recording;
  motion?: Motion;
} {
  if ((recording.contentVersion ?? 0) < 7) return { recording };
  const motion = track(recording.frames);
  const { stream, parts } = motion;
  if (!stream.length) return { recording };
  let cursor = 0;
  const latest = new Map<number, number>();
  const frames = recording.frames.map((frame) => {
    const { wreck } = frame;
    if (!wreck) return frame;
    for (const body of wreck.bodies) {
      stream[cursor++] = partNumber(body, parts, latest);
      stream[cursor++] = body.x;
      stream[cursor++] = body.y;
      stream[cursor++] = body.angle;
    }
    return { ...frame, wreck: { ...wreck, bodies: [] } };
  });
  return { recording: { ...recording, frames }, motion };
}

function part(value: unknown): value is BodyPose {
  if (!isRecord(value)) return false;
  return (
    typeof value.part === 'string' &&
    typeof value.boss === 'boolean' &&
    finiteValue(value.id) &&
    finiteValue(value.w) &&
    finiteValue(value.h) &&
    finiteValue(value.tint) &&
    finiteValue(value.alpha) &&
    finiteValue(value.x) &&
    finiteValue(value.y) &&
    finiteValue(value.angle) &&
    (value.injury === undefined || finiteValue(value.injury)) &&
    (value.charred === undefined || typeof value.charred === 'boolean') &&
    (value.arriving === undefined || typeof value.arriving === 'boolean')
  );
}

function valid(value: unknown, frames: number): value is Motion {
  return (
    isRecord(value) &&
    value.version === 1 &&
    Array.isArray(value.parts) &&
    value.parts.every(part) &&
    value.ends instanceof Uint32Array &&
    value.ends.length === frames &&
    value.stream instanceof Float64Array &&
    value.stream.length === (value.ends[frames - 1] ?? 0) * STRIDE
  );
}

function pose(motion: Motion, cursor: number): BodyPose {
  const { stream, parts } = motion;
  const index = stream[cursor],
    x = stream[cursor + 1],
    y = stream[cursor + 2],
    angle = stream[cursor + 3];
  const paint = index === undefined ? undefined : parts[index];
  if (!paint || !finiteValue(x) || !finiteValue(y) || !finiteValue(angle))
    throw new Error(damaged);
  return { ...paint, x, y, angle };
}

function bodySlice(motion: Motion, start: number, end: number) {
  const bodies: BodyPose[] = [];
  for (let cursor = start; cursor < end; cursor += STRIDE)
    bodies.push(pose(motion, cursor));
  return bodies;
}

/** Rehydrate exactly the selected archived scene. Old rows have no track. */
export function restoreMotion(
  recording: Recording,
  motion: unknown,
): Recording {
  if (motion === undefined) return recording;
  if (!valid(motion, recording.frames.length)) throw new Error(damaged);
  let cursor = 0;
  const frames = recording.frames.map((frame, index) => {
    const end = (motion.ends[index] ?? 0) * STRIDE;
    if (
      end < cursor ||
      end > motion.stream.length ||
      (!frame.wreck && cursor !== end)
    )
      throw new Error(damaged);
    if (!frame.wreck) return frame;
    const bodies = bodySlice(motion, cursor, end);
    cursor = end;
    return { ...frame, wreck: { ...frame.wreck, bodies } };
  });
  return { ...recording, frames };
}
