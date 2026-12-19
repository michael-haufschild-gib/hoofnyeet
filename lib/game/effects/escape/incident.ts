import { noise, type CarnageCue } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';

const cut = 2.38;
const names = ['brain', 'eyeball-right', 'tooth', 'heart'] as const;

interface Glass {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
}
interface Incident {
  age: number;
  cue: CarnageCue;
}

function secondHit(cues: readonly CarnageCue[], now: number) {
  let first: CarnageCue | undefined;
  const end = Math.min(6.2, now);
  for (const cue of cues) {
    if (cue.at > end) break;
    if (cue.kind !== 'impact' || cue.power < 1.72) continue;
    if (!first) first = cue;
    else if (cue.at - first.at >= cut + 0.1) return cue;
  }
  return first;
}

// A scripted breakup used to claim the lens even on the slightest
// graze. Live play reserves it for an actual high-energy blow. Look back
// no further than one close-up, including after the early theatre.
function severe(cues: readonly CarnageCue[], now: number) {
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (!cue || now - cue.at >= cut) break;
    if (cue.contact?.glass && cue.at <= now) return { cue, age: now - cue.at };
  }
  return undefined;
}

/** A foreground stain owns both edges until its passenger leaves. Pick a
 * maximum of two close-ups from the strongest early collisions. The clock
 * and contact history alone choose the actor, including on a backward cut. */
export function glass(
  cues: readonly CarnageCue[],
  now: number,
  graded = false,
): Incident | undefined {
  if (graded) return severe(cues, now);
  if (now < 0 || now >= 8.6) return;
  const last = secondHit(cues, now);
  if (last && now - last.at < cut) return { cue: last, age: now - last.at };
  return;
}

/** The actor is thrown from the real contact towards the glass, sticks for
 * one horrified beat, sprouts feet, and bolts off the closest edge. */
export function hatch(incident: Incident, frame: Glass) {
  const { w, h, zoom, world } = frame;
  const { cue, age } = incident;
  const seed = cue.seed;
  const part = names[Math.floor(noise(seed, 81) * 4)] ?? 'brain';
  // In narrow shots the kick dial sweeps up the right rail.
  const left = w < h * 1.25 || noise(seed, 29) < 0.5;
  const side = left ? -1 : 1;
  const size = Math.min(w * 0.204, h * 0.247, 136);
  const centre = left ? size * 0.69 : w - size * 0.69;
  const start = h * (0.334 + 0.191 * noise(seed, 33));
  const reach = smoothStep(0, 0.186, age);
  const fall = smoothStep(0.26, 1.37, age);
  const legs = smoothStep(0.77, 1.07, age);
  const flee = smoothStep(1.67, 2.35, age);
  const cock = smoothStep(1.25, 1.66, age);
  const spin = legs * Math.sin(25 * age);
  const hop = legs * Math.abs(Math.sin(25 * age));
  const squash =
    smoothStep(0.13, 0.189, age) * (1 - smoothStep(0.19, 0.363, age));
  const lean = side * (-0.26 + 0.19 * fall + 0.11 * spin + 0.3 * flee);
  const impactX = Math.min(w * 0.8, Math.max(w * 0.2, world.x + cue.x * zoom));
  const impactY = Math.min(
    h * 0.91,
    Math.max(h * 0.11, world.y + cue.y * zoom),
  );
  const localX =
    centre + side * size * (1.87 * flee - 0.23 * cock - 0.03 * spin);
  const localY =
    start + size * (fall * 0.53 + cock * 0.28 - 0.09 * hop - 0.23 * legs);
  return {
    x: impactX + (localX - impactX) * reach,
    y:
      impactY + (localY - impactY) * reach - h * 0.18 * 4 * reach * (1 - reach),
    size: size * (0.16 + 0.84 * reach) * (1 + squash * 0.14),
    stretch: 1 - 0.3 * squash + 0.04 * spin,
    turn: lean + side * 5.96 * (1 - reach),
    arm: spin,
    part,
    side,
    legs,
    age,
    stainX: centre,
    stainY: start,
    radius: size,
    seed,
  };
}

/** A single sampled actor and its point of contact on the glass. */
export type Runaway = ReturnType<typeof hatch>;
