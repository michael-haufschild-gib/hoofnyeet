import type { Sprite } from 'pixi.js';
import { deliveryRings } from '../data/course-tuning';
import { TRACK, type GameState } from '../simulation';
import { CATASTROPHES } from '../catalogue/catastrophes';
import type { BodyPose } from '../catalogue/wreck';
import { smoothStep } from '../weather/clock';
import { GROUND_Y, artFoot } from '../art/geometry';
import { touchesView } from '../art/visibility';
import { shadeBed } from '../art/trampoline';
import type { RenderStage } from './layers';

/**
 * Places the hazard props that mark each hundred metres of the course.
 *
 * Which trap stands at each marker rotates with the run's disaster index, so
 * consecutive attempts on one world are not identical.
 */
export function paintProps(
  r: RenderStage,
  s: GameState,
  time: number,
  title: boolean,
) {
  const traps = CATASTROPHES[s.world];
  const live = r.roadshow.draw(r, s, time, title);
  // Landing rotates the disaster for the wreck. Keep the roadside props
  // already in shot on their original marks, even after a rewind.
  const turn =
    (s.contentVersion ?? 0) >= 11 && s.reactive && s.wreck
      ? Math.floor(s.flightDistance / 100) % traps.length
      : 0;
  const index = s.disaster + traps.length - turn;
  for (let i = 0; i < r.courseProps.length; i++) {
    const p = r.courseProps[i];
    if (!p) continue;
    const spec = traps[(index + i + 1) % traps.length];
    if (title || !spec || live === i) p.visible = false;
    else placeTrap(r, p, spec.trap, i, time);
  }
}

function placeTrap(
  r: RenderStage,
  p: Sprite,
  art: string,
  index: number,
  time: number,
) {
  const texture = r.textures[art] ?? r.textures.cube;
  if (!texture) {
    p.visible = false;
    return;
  }
  const x = TRACK.trampoline + (index + 1) * 1000 + 180;
  const width = 135;
  const height = (width * texture.height) / texture.width;
  // Props pivot at the bottom. A tall one swings a full height at its tip.
  const sway = 0.03;
  p.visible = touchesView(
    r,
    x,
    GROUND_Y,
    width / 2 + height * sway,
    height + width * sway,
  );
  if (!p.visible) return;
  p.texture = texture;
  p.setSize(width, height);
  p.rotation = Math.sin(time * 1.8 + index) * sway;
  p.position.set(x, GROUND_Y - artFoot(art, width, height, p.rotation, 1));
}

/** Pulses the scoring rings, fading the set out once the wreck begins. */
export function paintRings(
  r: RenderStage,
  s: GameState,
  time: number,
  title: boolean,
  crash: boolean,
) {
  const alpha = crash && s.wreck ? Math.max(0, 1 - s.wreck.time / 0.35) : 1;
  const rings = deliveryRings(s);
  for (let i = 0; i < rings.length; i++) {
    const p = r.ringSprites[i];
    const ring = rings[i];
    if (!p || !ring) continue;
    // The outer stroke reaches radius 77 at rest, then pulses up to 105%.
    p.visible =
      !title &&
      alpha > 0 &&
      !s.rings.includes(i) &&
      touchesView(r, ring.x, ring.y, 81);
    if (!p.visible) continue;
    p.position.set(ring.x, ring.y);
    p.alpha = alpha;
    p.scale.set(1 + Math.sin(time * 3 + i) * 0.05);
  }
}

const softShadow = { color: 0x244237, alpha: 0.15 };
const shadowY = GROUND_Y + 2;

function propShadows(r: RenderStage, unit: number) {
  if (
    r.roadshow.visible &&
    r.roadshow.alpha > 0 &&
    touchesView(r, r.roadshow.x, shadowY, 62, 5)
  )
    r.shadow
      .ellipse(r.roadshow.x / unit, shadowY / unit, 62 / unit, 5 / unit)
      .fill(softShadow);
  for (const p of r.courseProps) {
    if (!p.visible) continue;
    const radius = p.width * 0.32;
    if (touchesView(r, p.x, shadowY, radius, 3)) {
      r.shadow
        .ellipse(p.x / unit, shadowY / unit, radius / unit, 3 / unit)
        .fill(softShadow);
    }
  }
}

// Pixi divides each ellipse quadrant into at least 2.3√(rx+ry) chords.
// Its maximum sagitta is π²/(32 × 2.3²) local units. Scale the debris
// together in a wide shot, keeping the error below 0.17 device pixels.
function shadowUnit(scale: number) {
  if (scale <= 0.36) return 8;
  if (scale <= 0.72) return 4;
  return scale <= 1.44 ? 2 : 1;
}

// Project both axes of the rotating cutout. A leg rolling onto its
// side spreads its shadow; a loose end swinging up pulls it back in.
function castPiece(r: RenderStage, b: BodyPose, unit: number) {
  const alpha = b.alpha * 0.18 * (1 + Math.min(0, b.y) / 400);
  if (alpha < 1 / 255) return;
  const reach = Math.max(8, 0.42 * b.w, 0.42 * b.h);
  if (!touchesView(r, b.x, shadowY, reach, 5)) return;
  const w2 = b.w * b.w,
    h2 = b.h * b.h;
  const roll = (h2 - w2) * Math.sin(b.angle) ** 2;
  const gap = -b.y - 0.42 * Math.sqrt(h2 - roll);
  const high = smoothStep(0, 210, gap);
  const radius = Math.max(8, Math.sqrt(w2 + roll) * (0.42 - 0.09 * high));
  r.shadow
    .ellipse(b.x / unit, shadowY / unit, radius / unit, (5 - 1.5 * high) / unit)
    .fill({ color: 0x223a30, alpha });
}

/** Test shadows on the ground independently. An airborne body can leave
 * the shot while its shadow still reaches the track. */
export function paintShadows(
  r: RenderStage,
  s: GameState,
  crash: boolean,
  ponyX: number,
) {
  const unit = crash ? shadowUnit(r.zoom * r.budget.resolution) : 1;
  r.shadow.clear();
  r.shadow.scale.set(unit);
  propShadows(r, unit);
  if (crash) {
    if (s.wreck) for (const b of s.wreck.bodies) castPiece(r, b, unit);
    return;
  }
  const contact = shadeBed(r.shadow, s, r);
  const high = smoothStep(0, 300, -s.y);
  const radius = 50 - 15 * high;
  const depth = 9 - 4 * high;
  if (!touchesView(r, ponyX, shadowY, radius, depth)) return;
  const alpha = (0.18 - 0.12 * contact) * (1 - 0.68 * high);
  r.shadow
    .ellipse(ponyX, shadowY, radius, depth)
    .fill({ color: 0x244237, alpha });
}
