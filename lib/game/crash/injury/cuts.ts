import type { CarnageCue } from '../../catalogue/escalation';
import type { Mechanism } from '../../data/disasters';
import type { Direction } from '../../catalogue/encores/riot';
import type { Cutaway } from './atlas';

const machinery: Partial<Record<Mechanism, Cutaway>> = {
  press: 'stack',
  piano: 'pleat',
  shredder: 'fringe',
  whisk: 'dice',
  chomp: 'bite',
  roller: 'spin',
  peel: 'peel',
  fence: 'flay',
  squeeze: 'bulge',
  escapement: 'gears',
  tractor: 'staple',
  slide: 'rasp',
  orbit: 'knot',
  glove: 'hole',
  pendulum: 'slice',
  blast: 'cinder',
};

const objects: Record<string, Cutaway> = {
  tyre: 'pleat',
  keys: 'staple',
  chop: 'slice',
  parade: 'stack',
  pulse: 'knot',
  haunt: 'rasp',
  brawl: 'hole',
  optic: 'bulge',
  wool: 'peel',
  orchestra: 'gears',
  baler: 'stack',
  piano: 'pleat',
  cabinet: 'staple',
  cog: 'gears',
  record: 'slice',
  flytrap: 'bite',
  jaws: 'bite',
  teeth: 'bite',
  donut: 'hole',
  glove: 'hole',
  squeezer: 'pleat',
  band: 'knot',
  corn: 'bulge',
  cheese: 'dice',
  pastry: 'glaze',
  aorta: 'knot',
  spur: 'flay',
  fossil: 'peel',
  drum: 'spin',
  alarm: 'gears',
  saw: 'fringe',
  skeleton: 'flay',
  tnt: 'cinder',
  barrel: 'grill',
};

const acts: Partial<Record<Direction['effect'], Cutaway>> = {
  treads: 'spin',
  pleats: 'pleat',
  gutSwing: 'knot',
  overpressure: 'bulge',
  suction: 'peel',
  tailoring: 'staple',
  mangle: 'fringe',
  dentistry: 'bite',
  press: 'stack',
  crank: 'gears',
  fondue: 'glaze',
  curds: 'dice',
  retoast: 'grill',
  ivories: 'slice',
  haymakers: 'hole',
};

/** Translate a scripted interaction into a cut unless it leaves the hide alone. */
export function actCut(act: Direction) {
  return acts[act.effect];
}

/** Resolve machinery and props first, then interpret slide, normal and speed without a gameplay random draw. */
export function hitCut(
  cue: CarnageCue,
  part?: string,
  machine?: Mechanism,
): Cutaway {
  const surface = cue.contact?.surface;
  if (surface && objects[surface]) return objects[surface];
  if (machine && machinery[machine]) return machinery[machine];
  if (part && objects[part]) return objects[part];
  const { slide = 0, speed = 0, nx = 0 } = cue.contact ?? {};
  const edge = Math.abs(slide);
  const draw = Math.imul(cue.seed ^ (cue.seed >>> 16), 0x45d9f3b) >>> 29;
  if (edge > Math.max(8, speed * 1.32)) return skid(slide, speed, draw);
  if (Math.abs(nx) > 0.7) return broadside(edge, speed, draw);
  return pancake(speed, draw);
}
function pancake(speed: number, draw: number) {
  if (speed > 18) return draw >= 4 ? 'bulge' : 'dice';
  return draw >= 4 ? 'stack' : 'staple';
}

// A glancing scrape grates the underside. A backwards skid catches the
// leading edge. Under more pressure the hide folds and starts to peel.
function skid(slide: number, speed: number, draw: number) {
  const edge = Math.abs(slide);
  if (edge <= 23) return draw >= 4 ? 'rasp' : 'spin';
  if (slide < 0) return draw >= 4 ? 'slice' : 'spin';
  return grate(edge, speed, draw);
}
function grate(edge: number, speed: number, draw: number) {
  if (edge > speed * 2.2) return draw >= 6 ? 'fringe' : 'rasp';
  if (edge > 34) return draw >= 4 ? 'flay' : 'fringe';
  if (draw % 2) return draw >= 4 ? 'rasp' : 'peel';
  return draw >= 4 ? 'fringe' : 'flay';
}
function broadside(edge: number, speed: number, draw: number) {
  const high = draw >= 4;
  if (edge > 5 && draw % 2) return high ? 'slice' : 'gears';
  if (speed > 12 && draw % 4 === 2) return high ? 'staple' : 'knot';
  return high ? 'hole' : 'pleat';
}
