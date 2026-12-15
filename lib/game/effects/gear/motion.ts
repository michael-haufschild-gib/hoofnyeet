import type { ArcadeShot } from '../../crew/sightlines';
import type { GearCue } from '../../equipment/cues';
import { smoothStep } from '../../weather/clock';
import { PLATES } from './plates';

/** Identity of the ability whose hero drawing gets a matching effect. */
export type Power = keyof typeof PLATES;

/** Test only own keys. Old films don't have a power drawing. */
export function hasPlate(item: string): item is Power {
  return Object.prototype.hasOwnProperty.call(PLATES, item);
}

const lengths: Record<Power, number> = {
  dentures: 0.57,
  carbon: 1.24,
  flush: 1.32,
  disco: 1.04,
  frog: 1.08,
  cod: 0.91,
};

/** Screen size is independent of how far the physics camera pulled back.
 * Give the larger side to a power and the other to extras such as dentures. */
export function billing(s: ArcadeShot, flight: boolean) {
  const h = Math.max(16, s.bottom - s.top);
  const r = Math.min(
    flight ? 149 : 225,
    s.w * (flight ? 0.244 : 0.292),
    h * (flight ? 0.34 : 0.443),
  );
  const size = Math.max(r, Math.min(s.w * 0.325, (s.loupe ?? 0) * 1.9));
  const side = s.x < s.w * 0.52 ? 1 : -1;
  const near =
    s.loupe ??
    Math.min(size * 0.46, (flight ? 73 : 52) * (s.subjectZoom ?? s.zoom));
  const px = Math.max(
    39,
    Math.min(size * 0.92, (side === 1 ? s.w - s.x : s.x) * 0.61),
  );
  const y = Math.max(
    s.top + px * 0.43,
    Math.min(s.bottom - px * 0.42, s.y - 0.24 * size),
  );
  const offset = Math.min(
    px * 0.9 + near,
    Math.max(px * 0.58, (side === 1 ? s.w - s.x : s.x) - px * 0.39),
  );
  return { s, size, near, side, px, ax: s.x + side * offset, ay: y };
}

/** Position of the lead, nearest free side and its prop on the current lens. */
export type Stage = ReturnType<typeof billing>;

/** A single continuous entrance. Never flash the plate for one stale tap. */
export function performance(item: Power, age: number) {
  const t = age / lengths[item];
  if (t < 0 || t >= 1) return;
  const strike = smoothStep(0.035, 0.35, t);
  const alpha = smoothStep(0, 0.091, t) * (1 - smoothStep(0.71, 1, t));
  const hit = Math.sin(Math.PI * strike);
  const pop = 0.63 + 0.37 * strike + 0.14 * hit;
  const squash = Math.sin(Math.PI * t) * Math.sin(t * 9);
  return { t, age, strike, hit, pop, alpha, squash };
}

/** A bounded list survives a seek. Use the newest visible cue of each
 * kind so simultaneous refunds never conceal the power that earned them. */
export function sequence(
  cues: readonly GearCue[],
  now: number,
  draw: (cue: GearCue, age: number, rank: number) => void,
) {
  let cast = 0;
  for (let i = cues.length - 1; i >= 0 && cast < 4; i--) {
    const cue = cues[i];
    if (!cue) continue;
    const age = now - cue.at;
    if (age >= 0.93) break;
    if (age < 0 || hasPlate(cue.item)) continue;
    draw(cue, age, cast++);
  }
}
