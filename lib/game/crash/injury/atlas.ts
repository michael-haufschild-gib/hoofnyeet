/** Paint order of the eighteen late cuts in the shared sheet. */
export const cutaways = [
  'cinder',
  'glaze',
  'grill',
  'fringe',
  'slice',
  'dice',
  'peel',
  'flay',
  'hole',
  'staple',
  'pleat',
  'stack',
  'gears',
  'bulge',
  'knot',
  'rasp',
  'spin',
  'bite',
] as const;

/** The fate of the current torso. Also names its Spine track. */
export type Cutaway = (typeof cutaways)[number];

/** Atlas order for limb skins, shrapnel, ribbons and flames. */
export const scraps = [
  'nick',
  'snap',
  'hang',
  'sinew',
  'sock',
  'stump',
  'brush',
  'cord',
  'hoof',
  'hide',
  'strip',
  'chain',
  'shaft',
  'jet',
  'vein',
  'fire',
  'bacon',
  'loop',
] as const;

/** Pixel height recoloured with the pony. Guests underneath keep their original colours. */
export const coatDepth = 720;

/** Packed rectangles in pixels for the atlas baker, player and Spine export. */
export function anatomyCells() {
  const frames: Record<
    string,
    {
      left: number;
      top: number;
      width: number;
      height: number;
    }
  > = {};
  const grid = (
    i: number,
    n: number,
    width: number,
    height: number,
    x = 0,
    y = 0,
  ) => ({
    left: x + (i % n) * width,
    top: y + Math.floor(i / n) * height,
    width,
    height,
  });
  for (const [i, name] of cutaways.entries()) {
    frames['flank' + i] = grid(i, 6, 162, 120);
    frames[name] = grid(i + 18, 6, 162, 120);
    frames['organ' + i] = grid(i, 9, 135, 135, 0, coatDepth);
  }
  for (const [i, name] of scraps.entries())
    frames[name] = grid(i, 3, 81, 120, 972);
  return frames;
}
