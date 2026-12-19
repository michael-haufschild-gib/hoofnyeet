import type { Sprite } from 'pixi.js';
import { flightFace } from '../equipment/expressions';
import { synergies } from '../content';
import { ponyPose } from '../art/pose';
import { LongNeck } from '../art/spine/neck';
import { poseMuzzle } from '../art/spine/face';
import { meetRoad } from './wreck/entry';
import { ROCKET_ART, rocketRigPose } from '../art/rocket-rig';
import { neck, rump } from '../art/spine/timelines';
import {
  PONY_BODY_Y,
  LONG_NECK,
  LEG_HIPS,
  LEG_SIZE,
  BENT_LEG,
  hoofOutline,
  hoofSupport,
  heel,
} from '../art/geometry';
import { TRACK, type GameState } from '../simulation';
import {
  bedGap,
  PLATE_HALF,
  trampolineBed,
  type TrampolineBed,
} from '../art/trampoline';
import { smoothStep } from '../weather/clock';
import type { RenderStage } from './layers';

/** Phases where the pony is off the ground and wears its startled face. */
const AIR_PHASES = ['flight', 'approach'];

/** Phases where the hooves rest on the track, so the body rides on them. */
const GROUNDED_PHASES = ['title', 'countdown', 'runup'];

/** Procedural pose for one frame, in world units and radians. */
type Pose = ReturnType<typeof ponyPose>;

/**
 * Places one body part in pony-local space, in pixels and radians.
 *
 * Every part except the head re-reads its texture each frame, because the
 * palette swap for the selected pony is resolved lazily and can change
 * between frames without the rig being rebuilt.
 */
function part(
  r: RenderStage,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
  rotation = 0,
  art = key,
) {
  const p = r.ponyParts[key];
  if (key !== 'head') p.texture = r.ponyTexture(art);
  p.position.set(x, y);
  p.width = w;
  p.height = h;
  p.rotation = rotation;
}

// The offset is measured from the bone to the centre of the painting.
// Translate that centre around the joint without changing any sprite anchors.
function hinge(joint: typeof neck, pose: Pose, turn: number) {
  const angle = pose.hinged ? turn : 0;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    x: joint.x + c * joint.dx - s * joint.dy,
    y: joint.y + s * joint.dx + c * joint.dy,
  };
}

/**
 * Lays out the torso, tail and four legs before fitting the face and hat.
 *
 * A grounded pony is lifted by the reach of its lowest hoof so the legs meet
 * the track. On the tongue the hips ride the spring itself, so a raised
 * kicking leg cannot suddenly drop the whole pony through the lower jaw.
 */
function poseBody(r: RenderStage, s: GameState, pose: Pose) {
  const grounded = GROUNDED_PHASES.includes(s.phase);
  const folded = r.textures.bentLeg ? pose.folded : 0;
  const bodyY = grounded
    ? -hoofSupport(
        pose.legs,
        pose.xScale,
        pose.yScale,
        s.rotation + pose.bodyAngle,
        r.impactEffects?.gallop,
        folded,
      )
    : PONY_BODY_Y +
      pose.bob * (s.phase === 'compression' ? 0.25 * s.quality : 1);
  r.pony.position.set(s.x, s.y + bodyY);
  r.pony.rotation = s.rotation + pose.bodyAngle;
  r.pony.scale.set(pose.xScale, pose.yScale);
  const tail = hinge(rump, pose, pose.tailAngle);
  part(r, 'tail', tail.x, tail.y, 43, 65, pose.tailAngle);
  part(r, 'torso', 0, 0, 108, 75);
  for (let i = 0; i < LEG_HIPS.length; i++) {
    const hip = LEG_HIPS[i];
    const bent = folded & (1 << i);
    part(
      r,
      hip.key,
      hip.x,
      hip.y,
      LEG_SIZE.width,
      bent ? BENT_LEG.height : LEG_SIZE.height,
      pose.legs[i],
      bent ? 'bentLeg' : 'straightLeg',
    );
  }
}

function jawPosition(pose: Pose, long: boolean, reduced: boolean) {
  const head = hinge(long ? LONG_NECK : neck, pose, pose.headAngle);
  if (long && !reduced) {
    const nod = Math.sin(pose.headAngle);
    head.x += nod * 12;
    head.y += nod * 14;
  }
  return head;
}

function poseFace(
  r: RenderStage,
  s: GameState,
  pose: Pose,
  air: boolean,
  long: boolean,
) {
  const headArt = air ? 'surprisedHead' : 'head';
  const mood = flightFace(s);
  const face = mood && r.textures[mood] ? mood : undefined;
  r.ponyParts.head.texture = r.ponyTexture(face ?? headArt);
  const live = face && (s.contentVersion ?? 0) >= 10;
  const width = face ? 86 : 71;
  const cheeks = face === 'puffFace' ? 104 : 96;
  const head = jawPosition(pose, long, r.reduced);
  part(
    r,
    'head',
    head.x + pose.headX,
    head.y + pose.headY,
    live ? cheeks : width,
    live ? 96 : 87,
    pose.headAngle,
  );
  poseMuzzle(r, s, pose, !!live);
  return headArt;
}

// The leg is pinned at the hip. Moving the knee changes both the height
// and the slope under the toe. Test the transformed outline at each reach.
function bedReach(
  r: RenderStage,
  leg: Sprite,
  bed: TrampolineBed,
  reach: number,
  clearance: number,
) {
  const m = r.pony.localTransform;
  const x = m.tx - TRACK.trampoline + m.a * leg.x + m.c * leg.y;
  const y = m.ty + m.b * leg.x + m.d * leg.y + clearance;
  const c = Math.cos(leg.rotation),
    s = Math.sin(leg.rotation);
  const ux = c * m.a + s * m.c,
    uy = c * m.b + s * m.d;
  const vx = c * m.c - s * m.a,
    vy = c * m.d - s * m.b;
  const outline = hoofOutline(leg.texture !== r.ponyTexture('straightLeg'));
  const clear = (ratio: number) => {
    for (const tip of outline) {
      const v = tip.y * ratio;
      const foot = x + ux * tip.x + vx * v;
      // Let the heel roll off the lip instead of bracing against empty air.
      const overhang = Math.max(0, Math.abs(foot) - PLATE_HALF);
      if (y + uy * tip.x + vy * v > bed.top(foot) + overhang * 2) return false;
    }
    return true;
  };
  if (clear(reach)) return reach;
  // Nine halvings leave less than a quarter of a painted unit at the sole.
  let low = 0,
    high = reach;
  for (let i = 0; i < 9; i++) {
    const mid = (low + high) / 2;
    if (clear(mid)) low = mid;
    else high = mid;
  }
  return low;
}

function shoePosition(r: RenderStage) {
  const hoof = r.ponyParts.frontLeg2;
  const shoe = r.gear['magnetic-horseshoe'];
  if (!hoof) throw Error('Unbuilt front leg');
  if (!shoe?.visible) return;
  shoe.rotation = hoof.rotation;
  const sole = heel(hoof);
  shoe.position.set(
    hoof.x - Math.sin(hoof.rotation) * sole,
    hoof.y + Math.cos(hoof.rotation) * sole,
  );
}

/** Fit the four soles after the launch close-up has set their true scale.
 * The far pair brace against the bed while the near legs can buck and
 * strike. As soon as the pony lifts, let each joint go back to full reach. */
export function plantHooves(r: RenderStage, s: GameState, edge: number) {
  if (meetRoad(r, s, edge)) return;
  const gap = bedGap(s);
  if (gap < 0 || gap > 68 || (s.phase === 'approach' && s.vy <= 0)) return;
  const press = smoothStep(14, 0, gap);
  // Keep the last descending steps clear and peel the toes off on lift.
  // Otherwise the enlarged heels can skid across the tongue in midair.
  const clearance = Math.min(9, gap * 0.55) * smoothStep(68, 48, gap);
  const bed = trampolineBed(s);
  // A rim strike holds the belly higher. Let the inside leg keep its
  // length as the rest of the painting squashes under the load.
  const stretch =
    0.16 + (0.25 * (1 - s.quality) * bed.dip) / TRACK.compressionDepth;
  r.pony.updateLocalTransform();
  for (const [i, hip] of LEG_HIPS.entries()) {
    const leg = r.ponyParts[hip.key];
    if (!leg) continue;
    if (i % 2 === 0) {
      const brace = Math.max(-0.28, Math.min(0.28, leg.rotation));
      leg.rotation += press * (brace - leg.rotation);
    }
    const reach =
      1 + stretch * press * smoothStep(0.95, 0.38, Math.abs(leg.rotation));
    leg.height *= bedReach(r, leg, bed, reach, clearance);
  }
  shoePosition(r);
}

/**
 * Hides every accessory, then shows and places the ones the run has earned.
 *
 * Sizes derive from the source artwork's aspect ratio, so a re-cut sprite
 * keeps its proportions. `combos` holds the active synergy ids.
 */
function poseGear(
  r: RenderStage,
  s: GameState,
  pose: Pose,
  combos: string[],
  air: boolean,
  time: number,
) {
  const has = (id: string) => s.equipment.includes(id);
  const gear = (
    id: string,
    on: boolean,
    x: number,
    y: number,
    w: number,
    h: number,
    angle = 0,
  ) => {
    const p = r.gear[id];
    if (!p) return;
    p.visible = on;
    p.position.set(x, y);
    p.width = w;
    p.height = h;
    p.rotation = angle;
  };
  for (const p of Object.values(r.gear)) p.visible = false;
  const rocket = rocketRigPose(s);
  gear(
    'jetpack',
    has('rocket'),
    rocket.x,
    rocket.y,
    (ROCKET_ART.height * r.textures.jetpack.width) / r.textures.jetpack.height,
    ROCKET_ART.height,
    rocket.angle,
  );
  gear('tnt', s.ability === 'dynamite', -26, 10, 42, 42, -0.12);
  // Feather roots remain planted at the shoulders while the tips sweep.
  // The far wing sits behind the torso and the near wing below the face.
  const wingHeight = (combos.includes('poultry') ? 112 : 85) * (air ? 1 : 0.72);
  gear(
    'wing-left',
    has('wings'),
    6,
    -17,
    (wingHeight * r.textures['wing-left'].width) /
      r.textures['wing-left'].height,
    wingHeight,
    (air ? -0.5 : -1.35) + pose.wingAngle,
  );
  gear(
    'wing-right',
    has('wings'),
    15,
    -23,
    (wingHeight * r.textures['wing-right'].width) /
      r.textures['wing-right'].height,
    wingHeight,
    (air ? -0.75 : -1.65) - pose.wingAngle * 0.8,
  );
  gear(
    'magnetic-horseshoe',
    has('magnet'),
    0,
    0,
    24,
    (24 * r.textures['magnetic-horseshoe'].height) /
      r.textures['magnetic-horseshoe'].width,
  );
  shoePosition(r);
  gear(
    'ghost-portal-ring',
    combos.includes('haunted'),
    0,
    -10,
    180,
    200,
    r.reduced ? 0 : time * 0.4,
  );
}

/** Recolours the body for the active synergies and refits the headwear. */
function poseAppearance(
  r: RenderStage,
  combos: string[],
  headArt: 'head' | 'surprisedHead',
  time: number,
) {
  r.ponyParts.torso.tint = combos.includes('arcade')
    ? 0x94fadd
    : combos.includes('meteor')
      ? 0xffa472
      : 0xffffff;
  r.headwear.fit(
    r.outfit.hat,
    r.ponyParts.head,
    headArt,
    combos.includes('party'),
    time,
    r.reduced || r.budget.density < 1,
    r.gentle,
  );
}

/**
 * Redraws the synergy halo behind the pony, in pony-local pixels.
 *
 * The graphic is cleared on every frame, so the reduced-motion setting leaves
 * an empty halo rather than a frozen one.
 */
function poseAura(r: RenderStage, combos: string[], time: number) {
  r.aura.clear();
  if (r.reduced) return;
  if (combos.includes('meteor'))
    r.aura
      .poly([-30, -45, -180, 0, -40, 40, -110, 0])
      .fill({ color: 0xff773d, alpha: 0.5 });
  if (combos.includes('arcade'))
    r.aura
      .circle(0, 0, 85 + Math.sin(time * 8) * 5)
      .stroke({ color: 0x4ceabf, width: 3, alpha: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = time * 2 + (i * Math.PI) / 4;
    if (combos.includes('junk'))
      r.aura
        .roundRect(Math.cos(a) * 90, Math.sin(a) * 70, 12, 7, 2)
        .fill(0x68879a);
    if (combos.includes('recital') || combos.includes('party'))
      r.aura
        .star(Math.cos(a) * 95, Math.sin(a) * 90, 5, 6)
        .fill([0xff7b8d, 0xffdb63, 0x5cdeb7][i % 3]);
  }
}

function fitNeck(r: RenderStage, long: boolean) {
  if (!long) {
    if (r.longNeck) r.longNeck.visible = false;
    return;
  }
  const collar = (r.longNeck ??= new LongNeck());
  const { torso, head } = r.ponyParts;
  if (!torso || !head) throw Error('Unbuilt pony');
  if (collar.parent !== r.pony) {
    collar.zIndex = 0;
    r.pony.addChildAt(collar, r.pony.getChildIndex(torso));
  }
  collar.fit(r, torso, head);
}

/**
 * Poses the controlled pony for one frame at `time` seconds of scene clock.
 *
 * The extended collar is built on first equip. Later poses only flex it.
 */
export function poseHorse(r: RenderStage, s: GameState, time: number) {
  const air = AIR_PHASES.includes(s.phase);
  const pose = ponyPose(s, time, r.reduced);
  const long = s.equipment.includes('long');
  poseBody(r, s, pose);
  const headArt = poseFace(r, s, pose, air, long);
  const combos = synergies(s.equipment).map((c) => c.id);
  poseGear(r, s, pose, combos, air, time);
  poseAppearance(r, combos, headArt, time);
  fitNeck(r, long);
  poseAura(r, combos, time);
}
