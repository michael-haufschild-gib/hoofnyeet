import { Container, Rectangle, type Texture } from 'pixi.js';
import { SkeletonPose } from '../../../art/spine/skeleton';
import { BoundSkin } from '../../../art/spine/skin';
import { noise, type CarnageCue } from '../../../catalogue/escalation';
import type { ArcadeShot } from '../../../crew/sightlines';
import { smoothStep } from '../../../weather/clock';
import { Players } from '../../gear/players';
import { surgeRig } from './surge-rig';

function bind(rear: Container, runoff: Container, ink: Texture, pool: Texture) {
  const rig = surgeRig();
  const skin = rig.skins[0]?.attachments;
  if (!skin) throw Error('Missing flood skin');
  const pose = new SkeletonPose(rig);
  const wave = new BoundSkin('crest', ink, pose, skin.wave.back);
  const spill = new BoundSkin('tide', pool, pose, skin.spill.front);
  wave.boundsArea = new Rectangle(-0.6, -2.03, 1.2, 2.6);
  spill.boundsArea = new Rectangle(-0.6, -0.4, 1.2, 2.1);
  rear.addChildAt(wave, 0);
  runoff.addChild(spill);
  return { pose, wave, spill };
}

// Time the drops to leave the breaking wave. Resolve the direction
// from the current velocity so a falling glob leads with the heavy end.
function spray(
  p: Players,
  frame: ArcadeShot,
  size: number,
  hit: CarnageCue,
  elapsed: number,
  last: boolean,
) {
  const { w, y, top } = frame;
  const height = Math.min(y - top - 23, size * (last ? 0.729 : 1.59));
  if (height < 12) return;
  if (!last && elapsed > 0.57 && hit.world !== 'moon') return;
  const range = Math.min(w * 0.472, size * 1.34);
  const count = last ? 6 : 8 + Math.round(10 * p.density);
  const gravity = hit.world === 'moon' ? 0.36 : 0.217;
  const period = last ? 0.129 : gravity;
  for (let i = 0; i < count; i++)
    droplet(p, frame, size, hit.seed, i, height, range, period, elapsed);
}

function droplet(
  p: Players,
  frame: ArcadeShot,
  size: number,
  seed: number,
  i: number,
  height: number,
  range: number,
  period: number,
  elapsed: number,
) {
  const { w, x, y } = frame;
  const u = noise(seed, i + 81);
  const v = noise(seed, i + 808);
  const dir = i % 2 ? 1 : -1;
  const lift = height * (0.37 + 0.63 * u);
  const apex = period * Math.sqrt(lift / height);
  const t = (elapsed + (i < 8 ? period * 0.41 : -v * 0.128)) / apex;
  if (t <= 0 || t >= 2) return;
  const vx = dir * (0.17 + v * 0.54) * range;
  const vy = (t - 1) * 2 * lift;
  const dx = x + dir * 0.31 * range + vx * t;
  const dy = y - lift * t * (2 - t);
  const width = size * (0.071 + (i < 4 ? 0.135 : 0.089) * v);
  if (dx < -width || dx > w + width) return;
  const stretch = 0.8 + Math.abs(1 - t) * 0.74;
  const taper = smoothStep(0, 0.21, t) * smoothStep(2, 1.79, t);
  const drop = p.gentle ? 'ink-syrup2' : 'droplet';
  p.print(drop, dx, dy, width * taper, Math.atan2(-vx, vy), 1, 1, stretch);
}

/** Gentle keeps the same trajectory and the second splash. The boot
 * pops two pastries out of a cloud of purple icing. */
export function icing(
  p: Players,
  frame: ArcadeShot,
  unit: number,
  age: number,
  density: number,
  hit: CarnageCue,
) {
  const { x, y, w, top } = frame;
  const last = age >= 0.832;
  const height = Math.min(unit * 0.91, (y - top) * 0.72);
  p.view.visible = true;
  p.begin(density, true);
  spray(p, frame, unit, hit, last ? age - 0.832 : age, last);
  for (const side of [-1, 1]) {
    const u = (age + 0.113) / (0.492 + side * 0.041);
    if (u >= 1) continue;
    const reach = Math.min(unit * 0.946, w * 0.413);
    const px = x + side * reach * (0.682 + u * 0.381);
    const py = y - 4 * height * u * (1 - u);
    const size = unit * 0.25 * smoothStep(1, 0.84, u);
    p.print(
      side < 0 ? 'donut' : 'pastry',
      px,
      py,
      size,
      side * (u - 0.375) * 9,
    );
  }
  p.end();
}

// The closest two jets hit opposite sides of the glass. Let the blobs
// run down at different speeds, leaving the centre clear for the joke.
function spatter(
  p: Players,
  frame: ArcadeShot,
  unit: number,
  age: number,
  side: number,
  late = false,
) {
  const { x, y, w, top } = frame;
  const shot = late ? 0.166 : 0.077;
  const flight =
    (age + (late ? 0.018 : 0.056)) / (shot + (late ? 0.018 : 0.056));
  const height = Math.min((y - top) * 0.713, unit * (late ? 0.523 : 0.987));
  const size = Math.min(
    unit * (late ? 0.424 : 0.568),
    w * 0.325,
    height * 0.82,
  );
  if (size < 10 || flight < 0 || age > 0.82) return;
  const edge = side > 0 ? w - 0.028 * size : 0.028 * size;
  if (flight < 1) {
    const reach = (edge - x) * (0.378 + 0.622 * flight);
    const lift = height * flight * (1.43 - 0.43 * flight);
    const turn = Math.atan2(
      (x - edge) * 0.622,
      height * (0.86 * flight - 1.43),
    );
    p.print('droplet', x + reach, y - lift, size * flight * 0.76, turn);
    return;
  }
  const t = age - shot;
  const slip = smoothStep(0.01, 0.734, t);
  const lip = y - height + size * slip * 0.335;
  const kick =
    0.67 + 0.51 * smoothStep(0, 0.045, t) - 0.231 * smoothStep(0.049, 0.175, t);
  const alpha = smoothStep(0.636, 0.268, t);
  const stretch = 0.9 + 0.342 * slip;
  p.print('clot', edge, lip, size * kick, side * 0.094, alpha, -side, stretch);
  const run = smoothStep(0.055, 0.637, t);
  const length = size * (0.214 + run * (late ? 0.715 : 1.28));
  const dx = edge - side * size * (0.165 - 0.045 * slip);
  const start = lip + size * 0.059 * stretch;
  const scale = Math.sqrt(length / (size * 0.165));
  p.print(
    'droplet',
    dx,
    start + length * 0.5,
    length / scale,
    0,
    alpha,
    1,
    scale,
  );
}

// A glistening piece of Buttercup surfs the first wave toward the
// audience, settles in the puddle, then gets launched by the last tap.
function castaway(
  p: Players,
  shot: ArcadeShot,
  unit: number,
  age: number,
  depth: number,
) {
  if (age < 0.045 || depth < 19) return;
  const { x, y, w } = shot;
  const time = Math.min(1, (age - 0.045) / 0.335);
  const skip = Math.max(0, age - 0.38);
  const boot = Math.max(0, age - 0.838);
  const hop = unit * (time * (1 - time) * 2.01 + boot * (4.2 - 11 * boot));
  const bounce = Math.sin(Math.min(1, skip * 6.4) * Math.PI) * unit * 0.074;
  const ride = smoothStep(0.372, 0.674, age);
  const fly = Math.min(1, 1.51 * boot);
  const left = Math.min(unit * 0.772, x * 0.765);
  const target =
    left > 0.27 * unit ? -left : Math.min(unit * 0.78, (w - x) * 0.87);
  const dx = x + target * (0.64 + 0.369 * time + fly * 1.8 - 0.137 * ride);
  const dy = y - hop - bounce + depth * (0.32 * time + 0.07 * ride);
  const size = Math.min(unit * 0.316, depth * 1.19) * (0.32 + 0.68 * time);
  const squash = 1 - 0.46 * smoothStep(0.063, 0, Math.abs(age - 0.38));
  const turn = Math.PI * 2 * time - 0.39 + 13 * boot - ride * 0.71;
  p.print('bloodshot', dx, dy, size, turn, 1, 1, squash);
  const wake = smoothStep(0.35, 0.409, age) * smoothStep(0.925, 0.832, age);
  const swell = 1.07 + smoothStep(0.537, 0.421, age) * 0.37;
  p.print('splat', dx, y + depth * 0.52, size * wake * swell, 0, 1, 1, 0.75);
}

/** Two pressure fronts in one fixed pose. The airborne liquid stays
 * behind the hero shoe. Only the runaway eyeball crosses the tread. */
export class Surge {
  readonly rear = new Container({ label: 'blood-wave', visible: false });
  readonly runoff = new Container({ label: 'runoff', visible: false });
  readonly near: Container;
  private readonly back: Players;
  private readonly front: Players;
  private rig?: ReturnType<typeof bind>;

  constructor(art: Record<string, Texture>) {
    this.back = new Players(art);
    this.front = new Players(art);
    this.near = this.front.view;
    this.near.label = 'castaway';
    this.rear.addChild(this.back.view);
    this.clear();
  }

  clear() {
    this.rear.visible = this.runoff.visible = this.near.visible = false;
  }

  draw(
    frame: ArcadeShot,
    unit: number,
    age: number,
    density: number,
    hit: CarnageCue,
  ) {
    const { bloodCrown, clot } = this.front.art;
    if (!bloodCrown || !clot || age < 0) return false;
    this.rig ??= bind(this.rear, this.runoff, bloodCrown, clot);
    const { pose, wave, spill } = this.rig;
    const { x, y, w, top, bottom } = frame;
    const last = age >= 0.832;
    const depth = Math.max(0, Math.min(unit * 0.455, bottom - y));
    const sweep = noise(hit.seed, 93) < 0.5 ? -1 : 1;
    pose.apply('blast', age);
    this.rear.visible = true;
    wave.visible = age < 0.394 || last;
    if (wave.visible) {
      wave.deform();
      wave.position.set(x, y);
      wave.scale.set(
        sweep * Math.min(w * 1.168, unit * 3.71),
        Math.max(0, Math.min(unit * 1.081, (y - top) * 0.833)),
      );
      wave.alpha = last
        ? smoothStep(1.04, 0.918, age)
        : smoothStep(0.394, 0.227, age);
    }
    this.back.begin(density, false);
    spray(this.back, frame, unit, hit, last ? age - 0.832 : age, last);
    this.back.end();
    this.runoff.visible = depth > 4;
    if (this.runoff.visible) {
      spill.deform();
      spill.position.set(x, y + depth * 0.165);
      spill.scale.set(Math.min(w * 1.18, unit * 3.24), depth * 0.745);
    }
    this.near.visible = true;
    this.front.begin(density, false);
    spatter(this.front, frame, unit, age, sweep);
    spatter(this.front, frame, unit, age, -sweep, true);
    castaway(this.front, frame, unit, age, depth);
    this.front.end();
    return true;
  }
}
