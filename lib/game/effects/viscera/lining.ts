import type { Wipeout } from '../../crash/injury/catalogue';

// The hanging organ foreshadows the ground injury. A single shader follows
// the original nine moving pins, including recoil on flips and flaps.
const fold = 1,
  eyes = 2,
  links = 3,
  stripe = 4,
  cubes = 5,
  frill = 6;
function lining(pattern: number, rgb: number, repeats: number) {
  return {
    pattern,
    color: new Float32Array([
      (rgb >> 16) / 255,
      ((rgb >> 8) & 255) / 255,
      (rgb & 255) / 255,
      repeats,
    ]),
  };
}
const plain = lining(0, 0xff467b, 0);
const tissue: Record<Wipeout, typeof plain> = {
  squeeze: lining(fold, 0xe43d4d, 11),
  peeper: lining(eyes, 0xffe5d8, 6),
  pilot: lining(stripe, 0xffd21a, 14),
  tongue: lining(links, 0xff6581, 2),
  links: lining(links, 0xe83a1a, 5),
  escape: lining(fold, 0xadb8d2, 8),
  allergy: lining(stripe, 0xffbc09, 5),
  roast: lining(stripe, 0xef6f16, 9),
  dice: lining(cubes, 0xffb987, 5),
  bloom: lining(fold, 0x91ce39, 6),
  twins: lining(cubes, 0xf04357, 9),
  pinata: lining(frill, 0xfc398e, 2),
  chomper: lining(cubes, 0xfff3ca, 8),
  burger: lining(links, 0xffba0e, 3),
  ghost: lining(frill, 0x4aecc8, 1),
};

/** The original shipment has no alternate costume. */
export function tissueFor(id?: Wipeout) {
  return id ? tissue[id] : plain;
}
