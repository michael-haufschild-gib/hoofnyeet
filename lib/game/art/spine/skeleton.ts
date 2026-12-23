type Turn = { time?: number; value?: number; curve?: number[] };
type Pair = { time?: number; x?: number; y?: number };
type Tracks = {
  rotate?: Turn[];
  translate?: Pair[];
  scale?: Pair[];
  translatex?: Turn[];
  translatey?: Turn[];
  scalex?: Turn[];
  scaley?: Turn[];
};
type Joint = {
  name: string;
  parent?: string;
  x?: number;
  y?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
};

interface Timeline {
  bones: Record<string, Tracks>;
  slots?: Record<
    string,
    { attachment: { time: number; name: string | null }[] }
  >;
  drawOrder?: { time: number; offsets: { slot: string; offset: number }[] }[];
}

interface Sheet {
  bones: Joint[];
  animations: Record<string, Timeline>;
}

// Spine's single-axis Bezier tracks interpolate ten straight segments
// through the cubic. Solve in time-value space with the exported handles.
function curveValue(
  points: number[],
  time: number,
  start: number,
  a: number,
  end: number,
  b: number,
) {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = points;
  // The Spine file uses doubles. Its time/value samples (including both
  // endpoints) are held in 32-bit floats by the player.
  let previousX = Math.fround(start),
    previousY = Math.fround(a);
  for (let i = 1; i <= 10; i++) {
    const t = i / 10,
      u = 1 - t;
    const l = u * u * u,
      m = 3 * u * u * t,
      n = 3 * u * t * t,
      r = t * t * t;
    const x = Math.fround(l * start + m * x1 + n * x2 + r * end);
    const y = Math.fround(l * a + m * y1 + n * y2 + r * b);
    if (time <= x)
      return (
        previousY + ((y - previousY) * (time - previousX)) / (x - previousX)
      );
    previousX = x;
    previousY = y;
  }
  return b;
}

// Return to setup before the first key, hold
// the last key indefinitely. No cursor survives a backwards cut.
function frameAt(keys: Turn[], time: number) {
  let i = keys.length - 1;
  while (i >= 0 && Math.fround(keys[i]?.time ?? 0) > time) i--;
  return i;
}

// Resolve paired keys directly. Dynamic property reads on the three Spine
// key shapes are otherwise repeated for both ends of every interpolation.
function value(key: Pair & Turn, field: 'x' | 'y' | 'value') {
  if (field === 'value') return key.value;
  return field === 'x' ? key.x : key.y;
}

function channel(
  keys: (Pair & Turn)[] | undefined,
  time: number,
  field: 'x' | 'y' | 'value',
  initial = 0,
) {
  if (!keys) return initial;
  const i = frameAt(keys, time);
  const k = keys[i];
  if (!k) return initial;
  const a = value(k, field) ?? initial;
  const next = keys[i + 1];
  if (!next) return Math.fround(a);
  const b = value(next, field) ?? initial;
  const start = k.time ?? 0;
  const end = next.time ?? start;
  if (k.curve) return curveValue(k.curve, time, start, a, end, b);
  const left = Math.fround(start);
  const fraction = (time - left) / (Math.fround(end) - left);
  const base = Math.fround(a);
  return base + (Math.fround(b) - base) * fraction;
}

function axis(
  pair: Pair[] | undefined,
  single: Turn[] | undefined,
  time: number,
  field: 'x' | 'y',
  initial = 0,
) {
  if (!single && !pair) return initial;
  return single
    ? channel(single, time, 'value', initial)
    : channel(pair, time, field, initial);
}

const rad = Math.PI / -180;

// Keep the complete world matrix. In particular a scaled parent can
// shear the end of an otherwise rigid chain. Reflect Y exactly once.
class Bone {
  readonly setup: Joint;
  readonly parent?: Bone;
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  x = 0;
  y = 0;
  angle = 0;
  dx = 0;
  dy = 0;
  sx = 1;
  sy = 1;

  constructor(setup: Joint, parent?: Bone) {
    this.setup = setup;
    this.parent = parent;
  }

  get rotation() {
    return Math.atan2(this.b, this.a);
  }
  get scaleX() {
    return Math.hypot(this.a, this.b);
  }
  get scaleY() {
    return Math.hypot(this.c, this.d);
  }

  read(track: Tracks | undefined, time: number, weight: number, add: boolean) {
    if (add && !track) return;
    const keep = add ? 1 : 0;
    this.angle =
      this.angle * keep + weight * channel(track?.rotate, time, 'value') * rad;
    this.dx =
      this.dx * keep +
      weight * axis(track?.translate, track?.translatex, time, 'x');
    this.dy =
      this.dy * keep -
      weight * axis(track?.translate, track?.translatey, time, 'y');
    this.sx =
      (add ? this.sx : 1) *
      (1 + weight * (axis(track?.scale, track?.scalex, time, 'x', 1) - 1));
    this.sy =
      (add ? this.sy : 1) *
      (1 + weight * (axis(track?.scale, track?.scaley, time, 'y', 1) - 1));
  }

  world() {
    const { parent: p, setup: rest } = this;
    const angle = this.angle + (rest.rotation ?? 0) * rad;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const x = (rest.x ?? 0) + this.dx;
    const y = -(rest.y ?? 0) + this.dy;
    const sx = (rest.scaleX ?? 1) * this.sx;
    const sy = (rest.scaleY ?? 1) * this.sy;
    if (!p) {
      this.a = cos * sx;
      this.b = sin * sx;
      this.c = -sin * sy;
      this.d = cos * sy;
      this.x = x;
      this.y = y;
      return;
    }
    this.x = p.x + p.a * x + p.c * y;
    this.y = p.y + p.b * x + p.d * y;
    this.a = (p.a * cos + p.c * sin) * sx;
    this.b = (p.b * cos + p.d * sin) * sx;
    this.c = (p.c * cos - p.a * sin) * sy;
    this.d = (p.d * cos - p.b * sin) * sy;
  }
}

/** A reusable pose for the game's Spine 4.2 rigs. Only the normal
 * inheritance mode and TRS timelines are authored. Slot switches
 * for gameplay equipment still belong to the current recorded action. */
export class SkeletonPose {
  private readonly sheet: Sheet;
  private readonly names = new Map<string, Bone>();
  readonly bones: Bone[] = [];

  constructor(sheet: Sheet) {
    this.sheet = sheet;
    for (const setup of sheet.bones) {
      const bone = new Bone(
        setup,
        setup.parent ? this.bone(setup.parent) : undefined,
      );
      this.bones.push(bone);
      this.names.set(setup.name, bone);
      bone.world();
    }
  }

  bone(name: string) {
    const bone = this.names.get(name);
    if (!bone) throw Error('Missing Spine bone ' + name);
    return bone;
  }

  /** Sampling a local, additive pose needs no matrix propagation. */
  local(name: string, time: number) {
    const channels = this.sheet.animations[name]?.bones;
    if (!channels) throw Error('Missing Spine animation ' + name);
    for (const bone of this.bones)
      bone.read(channels[bone.setup.name], time, 1, false);
  }

  /** Reset by default. An accent adds local offsets before propagation. */
  apply(name: string, time: number, weight = 1, add = false) {
    const channels = this.sheet.animations[name]?.bones;
    if (!channels) throw Error('Missing Spine animation ' + name);
    for (const bone of this.bones) {
      bone.read(channels[bone.setup.name], time, weight, add);
      bone.world();
    }
  }
}
