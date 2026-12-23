import type { Texture } from 'pixi.js';
import type { Wipeout } from '../../crash/injury/catalogue';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import type { SkeletonPose } from '../../art/spine/skeleton';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';

// The same seven physical chunks keep their original mass, spin and
// collision sound. Dress selected pieces as the cause of the accident.
// No extra particles, and the small bits really can hit a nearby prop.
const bits: Record<Wipeout, readonly (number | string | null)[]> = {
  squeeze: [8, null, 'teeth', null, 6],
  peeper: [8, 6, 8, null, 7, null, 6],
  pilot: [null, 8, 'helmet', null, 7],
  tongue: [8, 7, null, 6, null, 7],
  links: [7, 8, 7, null, 8, null, 7],
  escape: ['teeth', null, 7, null, 7],
  allergy: [8, 8, null, null, 8],
  roast: ['cheese', 8, 7, null, 6],
  dice: [8, 6, 8, 6, 7, 6, 8],
  bloom: [null, 8, null, 7, 8],
  twins: [8, null, 'teeth', null, 'teeth'],
  pinata: [8, 8, 'pastry', 8, 8, 'cheese', 8],
  chomper: ['teeth', 8, 8, null, 8],
  burger: [8, 'cheese', 7, 'cheese', 8, 6],
  ghost: ['ghost', 8, 7, null, 'ghost'],
};
const legs: Record<string, string> = {
  'skeletal-front-leg-bent': 'limb',
  'skeletal-front-leg-straight': 'knee',
  'skeletal-hind-leg': 'hock',
  'skeletal-hind-leg-flailing': 'heel',
};

/** Identify a detached segment even during the compact haystack finish. */
export function segment(b: BodyPose) {
  if (!b.injury) return;
  if (
    b.part === 'skeletal-torso' ||
    (b.part === 'cube' && b.w === 108 && b.h === 75)
  )
    return 'ribs';
  return legs[b.part];
}

type Clock = NonNullable<CrashFrame['carnage']>['spill'];
type Paint = { ponyTexture(part: string): Texture };
type Track = ConstructorParameters<
  typeof SkeletonPose
>[0]['animations'][string];

/** A joint release has its own clock. A hard landing can shear the
 * joints immediately. Soft landings may carry the rig over a second. */
export class Scatter {
  private spill?: Clock;
  private age = 0;
  private immediate = false;
  private readonly slots;
  private readonly debris;
  private readonly art;
  constructor(
    id: Wipeout,
    track: Track | undefined,
    art: Record<string, Texture>,
  ) {
    this.slots = track?.slots;
    this.debris = bits[id];
    this.art = art;
  }

  step(w: CrashFrame, reduced: boolean) {
    this.spill = w.carnage?.spill;
    // A miss can leave just three physics ticks before the sole lands.
    // Change the costume on the joint break and still play the recoil.
    this.immediate = !!w.jumpMiss;
    this.age =
      this.spill && !reduced
        ? (w.time - this.spill.at) / ROLLOUT_RATE
        : Infinity;
    return this.age >= 0 && this.age < 1.25 ? this.age : undefined;
  }

  dress(r: Paint, b: BodyPose) {
    const bone = segment(b);
    if (!bone) return this.fragment(r, b);
    const bare = this.slots?.[bone]?.attachment[1]?.time ?? 0;
    if (!this.immediate && this.age < bare)
      return r.ponyTexture(bone === 'ribs' ? 'torso' : 'straightLeg');
    return this.art[bone === 'ribs' ? 6 : 7];
  }

  private fragment(r: Paint, b: BodyPose) {
    if (!this.spill || (b.part !== 'jam' && !b.part.startsWith('eyeball-')))
      return;
    const slot = this.spill.pieces.indexOf(b.id);
    const part = this.debris[slot];
    if (typeof part === 'number') return this.art[part];
    if (part) return r.ponyTexture(part);
    return;
  }
}
