import type { CarnageCue } from '../../catalogue/escalation';
import { noise } from '../../catalogue/escalation';

/**
 * The most flames alive at once. `CombustionEffects` preallocates exactly this
 * many meshes, so `combustionCues` must never hand back more.
 */
export const COMBUSTION_CAP = 6;
/**
 * Seconds one ignition burns for. Past it `combustionPose` returns null and
 * the mesh holding that cue is released back to the pool.
 */
export const COMBUSTION_LIFE = 1.45;
const smooth = (n: number) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

/**
 * The billow for one ignition at `time`, or null when the cue is not an
 * ignition or has burnt out. `width` and `height` are world units, `burn` and
 * `heat` are 0..1 shader weights, and `y` is pinned at or above the ground
 * plane. `cue.power` is clamped to 0.4..2.2 before it sizes anything.
 */
export function combustionPose(cue: CarnageCue, time: number) {
  const age = time - cue.at;
  if (cue.kind !== 'ignite' || age < 0 || time >= cue.at + COMBUSTION_LIFE)
    return null;
  // It leaps past its size and drops back before it starts to feed.
  const growth = 1 - Math.exp(-17 * age) * Math.cos(19 * age);
  const power = Math.max(0.4, Math.min(2.2, cue.power));
  return {
    id: cue.id,
    age,
    x: cue.x,
    y: Math.min(-2, cue.y + 8),
    width: (118 + power * 84) * (0.4 + growth * 0.6),
    height: (142 + power * 92) * growth + age * 22,
    burn: smooth((age - 0.52) / (COMBUSTION_LIFE - 0.52)),
    seed: noise(cue.seed, 231) * 19,
    heat: 1 - smooth((age - 0.34) / 0.91),
  };
}

/** Recent visible contacts take the bounded pool. A stable tie-break protects
 * clips assembled from different event-array traversal orders. */
export function combustionCues(
  cues: readonly CarnageCue[],
  time: number,
  left: number,
  right: number,
  density: number,
) {
  return cues
    .filter(
      (c) =>
        c.kind === 'ignite' &&
        c.at <= time &&
        time < c.at + COMBUSTION_LIFE &&
        c.x > left - 200 &&
        c.x < right + 200,
    )
    .sort(
      (a, b) =>
        b.at - a.at ||
        b.power - a.power ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .slice(
      0,
      Math.min(
        COMBUSTION_CAP,
        Math.max(1, Math.ceil(COMBUSTION_CAP * density)),
      ),
    );
}
