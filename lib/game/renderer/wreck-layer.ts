import { bossPortrait } from '../crew/boss/portrait';
import { dressJaw } from './wreck/road-face';
import { runOver } from '../effects/riot/treads';
import { vibrato } from '../effects/riot/singers';
import { brakeAt } from '../catalogue/encores/banking';
import { crashFace } from '../equipment/expressions';
import { Texture } from 'pixi.js';
import { LongNeck } from '../art/spine/neck';
import { CrashSkin } from './wreck/crash-skin';
import { touchesView } from '../art/visibility';
import { synergies } from '../content';
import {
  controlledBody,
  type BodyPose,
  type CrashFrame,
} from '../catalogue/wreck';
import { FocusMarker } from './focus-marker';
import type { HeadArt } from '../art/headwear';
import type { GameState } from '../simulation';
import type { RenderStage } from './layers';

/** Debris parts that can still wear the run's headwear. */
function supportsHat(part: string): part is HeadArt {
  return (
    part === 'head' || part === 'surprisedHead' || part === 'offended-head'
  );
}

/** Debris parts the gentle setting redraws as skeletal stand-ins. */
const TAME_PARTS = ['jam', 'skeleton', 'bone'];

/** Sprite substitutes for debris the pony atlas has no artwork for. */
const BODY_ALIASES: Record<string, string> = {
  donut: 'jaws',
  tnt: 'cube',
  lollipop: 'bone',
  glove: 'helmet',
  officeGoose: 'goose',
  ufo: 'helmet',
  reaper: 'ghost',
  rescue: 'baler',
};

function buried(s: GameState, wreck: CrashFrame) {
  return (
    (s.contentVersion ?? 0) >= 9 &&
    (wreck.time > brakeAt(wreck.show?.bank) + 0.81 ||
      !!wreck.show?.stomp?.strike)
  );
}

/** Points the marker and its caption at the body the player still controls. */
export function paintMarker(r: RenderStage, s: GameState, crash: boolean) {
  const marker = r.playerMarker.parent;
  if (!(marker instanceof FocusMarker)) return;
  if (!crash || !s.wreck || buried(s, s.wreck)) return marker.hide();
  const body = controlledBody(s.wreck);
  // Eject and a detonating hijack can put the jaw itself in charge.
  // The moving mesh already inks it, even as it buckles.
  if (body && inkStage(r, looseHead(s, s.wreck, body))) return marker.hide();
  marker.draw(r, s.wreck, body, body ? bodyArt(r, body.part) : '');
}

/** Chooses the artwork key for one debris part under the gentle setting. */
function bodyArt(r: RenderStage, part: string) {
  if (!r.gentle) return part;
  if (part === 'teeth') return 'jaws';
  if (part === 'sausage') return 'wedge';
  if (part === 'eye' || part.startsWith('eyeball-')) return 'beachBall';
  if (!part.startsWith('skeletal') && !TAME_PARTS.includes(part)) return part;
  return part.includes('leg') ? 'straightLeg' : 'cube';
}

/** Dresses and places one debris sprite, creating it on the part's first frame. */
function placeBody(r: RenderStage, b: BodyPose, depth: number, face?: string) {
  let sprite = r.bodySprites.get(b.id);
  if (!sprite) {
    sprite = new CrashSkin();
    r.actors.addChild(sprite);
    r.bodySprites.set(b.id, sprite);
  }
  // A tumbling plank can extend half its diagonal in either direction.
  // Keep head sockets live since the hat is a separate, overhanging actor.
  const radius = Math.sqrt(b.w * b.w + b.h * b.h) / 2;
  sprite.alpha = b.alpha;
  sprite.visible =
    b.alpha > 0 && (supportsHat(b.part) || touchesView(r, b.x, b.y, radius));
  if (!sprite.visible) return;
  const key = face ?? bodyArt(r, b.part);
  const art =
    r.ponyTexture(key) ??
    r.textures[BODY_ALIASES[key] ?? 'cube'] ??
    Texture.EMPTY;
  sprite.zIndex = depth;
  sprite.position.set(b.x, b.y);
  sprite.rotation = b.angle;
  sprite.fit(art, face ? Math.max(b.w, b.h) : b.w, b.h);
  sprite.tint = b.boss && face ? 0xffffff : b.tint;
  return sprite;
}

// The unbroken rig's face, legs and tail must stay in front of its torso.
// Ordinals restore every previous layer when the player changes bodies.
function depth(
  body: BodyPose,
  focus: BodyPose | undefined,
  wreck: CrashFrame,
  index: number,
) {
  const count = wreck.bodies.length;
  if (body === focus) return count + 2;
  if (
    focus?.part === 'torso' &&
    (supportsHat(body.part) ||
      body.part === 'straightLeg' ||
      body.part === 'tail')
  )
    return count + 3 + index;
  return index + 1;
}

function faceOf(b: BodyPose, wreck: CrashFrame, face?: string, rival?: string) {
  if (b.boss) return rival;
  return b.id === wreck.headId && supportsHat(b.part) ? face : undefined;
}

// The loose head can fly back over the wreck even after the final brake.
// Keep its assigned socket above debris without uncovering a transformed prop.
function looseHead(s: GameState, wreck: CrashFrame, body: BodyPose) {
  return (
    body.id === wreck.headId &&
    body.part === 'offended-head' &&
    body.alpha > 0 &&
    (s.contentVersion ?? 0) >= 10 &&
    wreck.show?.bank?.untimed
  );
}

function feature(r: RenderStage, s: GameState, wreck: CrashFrame) {
  if ((s.contentVersion ?? 0) < 9) return;
  const mood = crashFace(wreck, r.gentle, s.contentVersion);
  return mood && r.textures[mood] ? mood : undefined;
}

/** Track loose parts by body ID, lifting the active one just above its rim.
 * Pixi only re-sorts on depth changes. */
export function paintBodies(r: RenderStage, s: GameState, crash: boolean) {
  const wreck = crash ? s.wreck : null;
  if (wreck) {
    paintCast(r, s, wreck);
    if (s.equipment.includes('long')) wreckNeck(r, wreck);
    else if (r.longNeck) r.longNeck.visible = false;
  }
  if (r.bodySprites.size !== (wreck?.bodies.length ?? 0))
    retireBodies(r, wreck);
}

/** Fit after both end sprites have buckled. The first loose head frame
 * leaves no flesh stretching back through the wreckage. */
function wreckNeck(r: RenderStage, w: CrashFrame) {
  const head = w.bodies.find((b) => b.id === w.headId);
  const torso =
    head?.part === 'surprisedHead' && w.bodies.find((b) => b.part === 'torso');
  const body = torso && r.bodySprites.get(torso.id);
  const face = head && r.bodySprites.get(head.id);
  if (
    !torso ||
    !body ||
    !face?.visible ||
    !body.visible ||
    w.show?.stomp?.strike
  ) {
    if (r.longNeck) r.longNeck.visible = false;
    return;
  }
  const neck = (r.longNeck ??= new LongNeck());
  if (neck.parent !== r.actors) r.actors.addChild(neck);
  neck.zIndex = Math.min(face.zIndex, body.zIndex) - 0.5;
  neck.fit(r, body, face, torso.w / 108);
}

function sing(
  sprite: CrashSkin,
  reduced: boolean,
  wreck: CrashFrame,
  b: BodyPose,
) {
  if (!reduced && b.part === 'banshee') sprite.scale.y *= vibrato(wreck, b);
}

function inkStage(r: RenderStage, loose?: boolean) {
  return loose && r.appCreated && 'gl' in r.app.renderer ? r : undefined;
}

function bossArt(r: RenderStage, s: GameState, wreck: CrashFrame) {
  if (!s.boss || !s.bill?.boot) return;
  const key = bossPortrait(s.world, wreck, r.gentle, s.contentVersion);
  return key && r.textures[key] ? key : undefined;
}

function paintCast(r: RenderStage, s: GameState, wreck: CrashFrame) {
  const focus = buried(s, wreck) ? undefined : controlledBody(wreck);
  const face = feature(r, s, wreck);
  const rival = bossArt(r, s, wreck);
  let index = 0;
  for (const b of wreck.bodies) {
    const loose = looseHead(s, wreck, b);
    const order = depth(b, focus, wreck, index++);
    const sprite = placeBody(
      r,
      b,
      loose ? wreck.bodies.length * 2 + 3 : order,
      faceOf(b, wreck, face, rival),
    );
    if (!sprite) continue;
    if (loose) dressJaw(r, wreck, sprite);
    sing(sprite, r.reduced, wreck, b);
    sprite.bend(wreck, b, r.reduced, inkStage(r, loose));
  }
  paintStains(r, wreck);
  if (!r.reduced) runOver(r.bodySprites, wreck);
}

// Read each wet contact once, newest first. The live prop owns the
// paint's transform, so even a rewind can pick up mid-tumble.
function paintStains(r: RenderStage, w: CrashFrame) {
  const ink = r.textures.clot;
  const cues = w.carnage?.cues;
  if (r.gentle || !ink || !cues) return;
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (!cue || w.time - cue.at >= 4) break;
    const stain = cue.contact?.stain;
    if (!stain || cue.propId === undefined || w.time < cue.at) continue;
    r.bodySprites.get(cue.propId)?.smear(stain, w.time - cue.at, ink);
  }
}

// Place new arrivals first. A size mismatch then means at least one old body
// has vanished, including when a replay seek replaced it with a fresh ID.
function retireBodies(r: RenderStage, wreck: CrashFrame | null) {
  const visible = new Set<number>();
  if (wreck) for (const body of wreck.bodies) visible.add(body.id);
  for (const [id, sprite] of r.bodySprites) {
    if (visible.has(id)) continue;
    sprite.destroy();
    r.bodySprites.delete(id);
  }
}

function headSocket(wreck: CrashFrame) {
  for (const b of wreck.bodies) {
    if (
      wreck.headId === undefined ? supportsHat(b.part) : b.id === wreck.headId
    )
      return b;
  }
  return undefined;
}

/**
 * Keeps the hat on the severed head and lifts it above every other actor.
 *
 * The wreck names its head socket explicitly when it has one; otherwise the
 * first head-shaped part wears the hat.
 */
export function paintCrashHat(
  r: RenderStage,
  s: GameState,
  time: number,
  crash: boolean,
) {
  const socket = r.crashHeadwear.view;
  const head = crash && s.wreck ? headSocket(s.wreck) : undefined;
  const sprite = head ? r.bodySprites.get(head.id) : undefined;
  if (
    !head ||
    !supportsHat(head.part) ||
    !sprite?.visible ||
    (s.wreck && buried(s, s.wreck) && !looseHead(s, s.wreck, head))
  ) {
    socket.visible = false;
    return;
  }
  socket.zIndex = Number.MAX_SAFE_INTEGER;
  socket.skew.x = sprite.skew.x;
  r.crashHeadwear.fit(
    r.outfit.hat,
    sprite,
    head.part,
    synergies(s.equipment).some((c) => c.id === 'party'),
    time,
    r.reduced || r.budget.density < 1,
    r.gentle,
  );
}

/**
 * Advances the loose confetti particles by `dt` seconds and destroys the ones
 * whose life has run out.
 */
export function stepParticles(r: RenderStage, dt: number) {
  for (const p of r.particles) {
    p.life -= dt;
    p.sprite.x += p.vx * dt;
    p.sprite.y += p.vy * dt;
    p.vy += 200 * dt;
    p.sprite.rotation += dt * 4;
    p.sprite.alpha = Math.max(0, p.life);
  }
  r.particles = r.particles.filter((p) => {
    if (p.life <= 0) {
      p.sprite.destroy();
      return false;
    }
    return true;
  });
}

/** Paints the full-screen impact flash, which reduced motion suppresses. */
export function paintFlash(r: RenderStage, s: GameState) {
  r.screenFx.clear();
  if (!r.reduced && s.wreck && s.wreck.flash > 0)
    r.screenFx
      .rect(0, 0, r.w, r.h)
      .fill({ color: 0xfff0bc, alpha: s.wreck.flash * 0.25 });
}

/**
 * Advances every effect owner for the frame, in the order their layers are
 * painted.
 *
 * Each owner reads the adaptive density budget, so a struggling frame thins
 * the effects rather than dropping the whole scene.
 */
export function updateEffects(r: RenderStage, s: GameState, time: number) {
  r.perkEffects.update(
    s,
    time,
    r.pony,
    r.zoom,
    r.reduced,
    r.budget.density,
    r.gear.jetpack,
    r,
  );
  r.impactEffects.update(time, s, r.reduced, r.world, r.gentle, r);
  r.routineShow.update(s, time, r);
  r.combinationShow.update(s, time, r.gentle, r.reduced, r.budget.density);
  r.carnageEffects.update(s, r);
}
