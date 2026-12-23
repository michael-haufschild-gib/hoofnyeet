/** The sixteenth slot is the original progression to a bare skull. */
export const wipeouts = [
  'squeeze',
  'peeper',
  'pilot',
  'tongue',
  'links',
  'escape',
  'allergy',
  'roast',
  'dice',
  'bloom',
  'twins',
  'pinata',
  'chomper',
  'burger',
  'ghost',
] as const;

/** Alternate damage page selected at booking, before any impact rolls. */
export type Wipeout = (typeof wipeouts)[number];

/** Odd strides visit all sixteen outcomes before wrapping. This uses
 * no physics random draws. A shared seed can reproduce the same injury. */
export function injuryAt(seed: number, attempt: number) {
  const first = (Math.imul(seed & 0xffff, 0x7feb352d) >>> 28) + (seed >>> 16);
  const stride = ((seed >>> 11) & 14) + 1;
  return wipeouts[(first + attempt * stride) & 15];
}

type History = readonly { wipeout?: Wipeout }[];

/** Five complete turns of the lower seed word preserve the opening,
 * its rule, the apex and the finale. Since five is coprime to sixteen,
 * every sixteen of these seeds offer every injury on the very same ticket.
 * The search ends before the upper word wraps.
 * `news` counts what a seed has to offer, up to `all`. */
export function freshSeed(
  seed: number,
  news: (option: number) => number,
  all = 1,
) {
  const step = (seed < 0x80000000 ? 5 : -5) * 0x10000;
  let choice = seed;
  let most = -1;
  for (let i = 0; i < 6000 && most < all; i++) {
    const option = seed + i * step;
    const worth = news(option);
    if (worth <= most) continue;
    choice = option;
    most = worth;
  }
  return choice;
}

/** A fixed-seed personal rematch can stand in for a recent injury.
 * Replays carry the selection. Linked challenges keep the printed one. */
export function encoreInjury(seed: number, attempt: number, recent: History) {
  for (let i = 0; i < 16; i++) {
    const role = injuryAt(seed, attempt + i);
    if (!recent.some((b, j) => j < 12 && b.wipeout === role)) return role;
  }
  return;
}

/** The recorded double accent for a given fourth-stage reveal. */
export function wipeoutSound(id: Wipeout) {
  return `wipeout-${id}` as const;
}

/** All recorded injury cues for the local media inventory. */
export const wipeoutSounds = wipeouts.map(wipeoutSound);

/** One small bank for the reveal and either follow-up under an outside pad. */
export function injuryBank(id: Wipeout) {
  return [wipeoutSound(id), `recoil-${id}`, `belch-${id}`] as const;
}

/** Optional live and replay recordings, never part of the launch set. */
export const injuryAudio = wipeouts.flatMap(injuryBank);

const retorts: ReadonlySet<string> = new Set(
  injuryAudio.filter((sound) => !sound.startsWith('wipeout-')),
);

/** A follow-up briefly replaces the ordinary burst and whoop. */
export function isRetort(
  sound: string,
): sound is ReturnType<typeof injuryBank>[1 | 2] {
  return retorts.has(sound);
}

/** Same order as the cutaway poses. One wet attack and its toy
 * punchline are printed together, so they take only one voice. */
export const ruptureSounds = [
  'rupture-ribs',
  'rupture-sling',
  'rupture-links',
  'rupture-spray',
  'rupture-lunch',
  'rupture-zip',
] as const;

/** These little additions are optional on live and recorded courses. */
export function isRuptureCue(sound: string) {
  return sound.startsWith('rupture-');
}

/** Immutable stage transitions survive trimmed cue lists and replay seeks. */
export interface Wound {
  id: Wipeout;
  tier: 1 | 2 | 3 | 4;
  at: number;
}
