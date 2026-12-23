import { Sprite, Graphics, type Renderer, type Texture } from 'pixi.js';
import { printTexture } from './shaders/texture-print';
import { touchesView, type WorldView } from '../art/visibility';
import { shrink, solid } from './motion/exit';
import { impactMote, type MoteMotion } from './motion/impact-motion';
import type { GameEvent, GameState } from '../simulation';

/** A live debris sprite paired with the closed-form motion that poses it. */
export interface Mote extends MoteMotion {
  sprite: Sprite;
}

/** Debris silhouettes: a rolled puff, a four-point sparkle, a hard shard. */
export type MoteKind = 'dust' | 'shard' | 'star';

const TEXTURE_INDEX: Record<MoteKind, number> = { dust: 0, star: 1, shard: 2 };

const INK = 0x3a1c36;

/** A rolled puff, flat where it left the ground. */
function puff() {
  const lobes = [
    [13, 41, 11],
    [23, 27, 15],
    [42, 24, 17],
    [53, 40, 10],
    [33, 41, 13],
  ] as const;
  const g = new Graphics();
  for (const [x, y, r] of lobes) g.circle(x, y, r + 2.6).fill(INK);
  for (const [x, y, r] of lobes) g.circle(x, y, r).fill(0xffffff);
  for (const [x, y, r] of lobes) g.circle(x, y + 3, r - 3).fill(0xe9dccb);
  for (const [x, y, r] of lobes) g.circle(x - 1, y - 1, r - 3.4).fill(0xffffff);
  return g
    .moveTo(30, 33)
    .bezierCurveTo(28, 20, 47, 17, 47, 28)
    .bezierCurveTo(47, 34, 39, 34, 39, 29)
    .stroke({ color: INK, width: 2, cap: 'round' });
}

/** Draw the three debris silhouettes in sprite order on this context. */
export function printDebris(renderer: Renderer) {
  const shapes = [
    puff(),
    new Graphics().star(16, 16, 4, 15, 4).fill(0xffffff),
    new Graphics().poly([0, 0, 19, 4, 7, 17]).fill(0xffffff),
  ];
  const textures: Texture[] = [];
  try {
    for (const shape of shapes) textures.push(printTexture(renderer, shape));
    return textures;
  } catch (error) {
    for (const texture of textures) texture.destroy(true);
    throw error;
  } finally {
    for (const shape of shapes) shape.destroy();
  }
}

const SPARKLE_SOUNDS = ['ring', 'flap', 'flip', 'ghost'];

/** Sounds that shake the camera and throw a full spread of debris. */
export const IMPACT_SOUNDS = [
  'land',
  'bounce',
  'explosion',
  'boneclatter',
  'metalcrash',
  'woodbreak',
  'piano',
  'baler',
  'teethchomp',
];

/** The impacts violent enough for a wide spread and the larger caption. */
export const BIG_SOUNDS = ['explosion', 'bounce', 'land', 'boneclatter'];

/** Caption text per impact sound; anything unlisted reads 'CRUNCH!'. */
export const BURST_LABELS: Record<string, string> = {
  explosion: 'KABLOOEY!',
  bounce: 'SPROING!',
  land: 'OH, HAY NO.',
  boneclatter: 'FLAT PACK.',
  metalcrash: 'CLONK!',
  piano: 'B FLAT.',
  baler: 'BALED IT!',
  teethchomp: 'CHOMP!',
};

/**
 * True for a weightless flourish — a ring, flap, flip, ghost hop or glide —
 * which scatters sparkles rather than debris. A propelled flap is excluded:
 * the bean plume already owns that beat and would fight the sparkles.
 */
export function sparkleCue(e: GameEvent, sound: string) {
  return (
    (SPARKLE_SOUNDS.includes(sound) && !e.propulsion) || e.kind === 'glide'
  );
}

/**
 * Shape for piece `index` of one impact spread: the first four are puffs of
 * dust, and the rest alternate shards with an occasional sparkle so the throw
 * reads as wreckage instead of confetti.
 */
export function debrisKind(index: number): MoteKind {
  return index < 4 ? 'dust' : index % 4 === 0 ? 'star' : 'shard';
}

/**
 * The puffs keep the colour of the road. The wreckage cycles through four
 * colours, and candy mode swaps its single blood red for pink.
 */
export function debrisTint(index: number, gentle: boolean) {
  if (debrisKind(index) === 'dust') return index % 2 ? 0xf3e2c6 : 0xffffff;
  return [0xffdd65, 0xf2b278, gentle ? 0xff8dd9 : 0xe46a53, 0x83cfaa][
    index % 4
  ];
}

/**
 * Destroys every mote whose life had already ended by `born` seconds and
 * returns the survivors as a new array. Capacity is judged at the contact
 * tick, so a slow frame cannot discard debris a later contact should see.
 */
export function pruneMotes(motes: Mote[], born: number) {
  return motes.filter((m) => {
    if (born < m.born + m.life) return true;
    m.sprite.destroy();
    return false;
  });
}

/** Keep off-camera debris alive. A cut or a seek can bring it back while
 * the clock is frozen. Compact expired pieces in place in their draw order. */
export function poseMotes(motes: Mote[], time: number, view?: WorldView) {
  let live = 0;
  for (const m of motes) {
    const pose = impactMote(m, time);
    if (!pose && time >= m.born + m.life) {
      m.sprite.destroy();
      continue;
    }
    motes[live++] = m;
    // The square sprite's half-diagonal covers every spin angle.
    m.sprite.visible =
      !!pose &&
      (!view || touchesView(view, pose.x, pose.y, pose.size * Math.SQRT1_2));
    if (!pose || !m.sprite.visible) continue;
    m.sprite.position.set(pose.x, pose.y);
    m.sprite.rotation = pose.angle;
    m.sprite.alpha = solid(pose.alpha);
    // Set both axes in one transform update, including non-square shards.
    const { width, height } = m.sprite.texture.orig;
    const size = pose.size * shrink(pose.alpha);
    m.sprite.scale.set(size / width, size / height);
  }
  motes.length = live;
}

/** Dust drifts upward on a slight rise, swells, and barely spins. */
function dustMote(
  sprite: Sprite,
  x: number,
  y: number,
  born: number,
  a: number,
  rng: () => number,
): Mote {
  const speed = 30 + rng() * 80;
  const size = 24 + rng() * 26;
  const angle = 0.6 * rng() - 0.3;
  return {
    sprite,
    born,
    x,
    y,
    angle,
    life: 0.45 + rng() * 0.4,
    vx: Math.cos(a) * speed,
    vy: -25 - rng() * 70,
    gravity: -20,
    size,
    grow: 2.1,
    spin: 0.3,
    opacity: 1,
  };
}

/** Shards and sparkles are thrown outward and tumble; a shard falls sixteen
 * times harder than a sparkle, which is what separates the two on screen. */
function debrisMote(
  sprite: Sprite,
  star: boolean,
  x: number,
  y: number,
  born: number,
  a: number,
  rng: () => number,
): Mote {
  const speed = 70 + rng() * 250;
  const size = star ? 5 + rng() * 12 : 4 + rng() * 13;
  const angle = rng() * 6.28;
  return {
    sprite,
    born,
    x,
    y,
    angle,
    life: 0.42 + rng() * 0.43,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed - 60,
    gravity: star ? 30 : 320,
    size,
    grow: 0,
    spin: 4 + rng() * 9,
    opacity: 1,
  };
}

/**
 * Builds one debris sprite, already positioned at `x`/`y` in world units,
 * tinted, rotated and hidden, together with the motion `impactMote` replays
 * it from. `textures` is the shared [dust, star, shard] set and `born` is the
 * scene time in seconds at contact. `rng` is drawn from exactly six times
 * whichever shape is thrown, so a replay reproduces the same piece. The
 * sprite is left unparented: the caller owns the display order.
 */
export function spawnMote(
  textures: Texture[],
  kind: MoteKind,
  x: number,
  y: number,
  color: number,
  born: number,
  rng: () => number,
): Mote {
  const sprite = new Sprite(textures[TEXTURE_INDEX[kind]]);
  sprite.anchor.set(0.5);
  sprite.position.set(x, y);
  sprite.tint = color;
  const a = rng() * Math.PI * 2;
  const mote =
    kind === 'dust'
      ? dustMote(sprite, x, y, born, a, rng)
      : debrisMote(sprite, kind === 'star', x, y, born, a, rng);
  sprite.rotation = mote.angle;
  sprite.visible = false;
  return mote;
}

/**
 * The black hole's well at `x`/`y`: a dark core with a bright rim, ringed by
 * three flattened orbits that fade out over the ability's 1.3 s life.
 */
export function drawSingularity(
  g: Graphics,
  x: number,
  y: number,
  age: number,
) {
  g.circle(x, y, 50 * (1 + Math.sin(age * 30) * 0.06))
    .fill(0x182233)
    .circle(x, y, 60)
    .stroke({ color: 0xa7f6e8, width: 5 });
  for (let i = 0; i < 3; i++)
    g.ellipse(x, y, 85 + i * 12, 22 + i * 9).stroke({
      color: 0xbf90eb,
      width: 2,
      alpha: 1 - age / 1.3,
    });
}

/**
 * Three shock rings racing out from a triggered ability at `x`/`y`, tinted
 * per ability and thinning as `age` in seconds approaches the 1.3 s cutoff.
 */
export function drawAbilityRings(
  g: Graphics,
  ability: string,
  x: number,
  y: number,
  age: number,
) {
  const color =
    ability === 'ghost'
      ? 0x85fadd
      : ability === 'dynamite'
        ? 0xff8c55
        : 0xffec98;
  for (let i = 0; i < 3; i++)
    g.circle(x, y, Math.max(0, age - i * 0.1) * 260).stroke({
      color,
      width: Math.max(1, 8 - age * 5),
      alpha: Math.max(0, 1 - age),
    });
}

/** Poses the sparkle tail behind a pony in flight. The pool is fixed and
 * every sample is a fraction of a 0.05 s cycle behind the one before it, so
 * the tail reads the same at any frame rate. Beans replace it with a plume. */
export function poseFlightTrail(
  trail: readonly Sprite[],
  time: number,
  s: GameState,
  reduced: boolean,
  density: number,
) {
  const count =
    s.phase === 'flight' && !reduced && !s.equipment.includes('beans')
      ? trail.length * density
      : 0;
  const phase = time % 0.05;
  let index = 0;
  for (const p of trail) {
    const i = index++;
    p.visible = i < count;
    if (!p.visible) continue;
    const age = phase + i * 0.05;
    p.position.set(
      s.x - 45 - s.vx * age * 0.7,
      s.y - 40 - s.vy * age * 0.5 + Math.sin(time * 9 - i) * 7,
    );
    p.rotation = time * 3 + i * 1.7;
    p.width = p.height = (7 + Math.sin(i * 3.7) * 3) * (1 - age);
    p.alpha = (1 - age / 0.6) * 0.75;
  }
}
