import type { Sprite } from 'pixi.js';
import { RINGS, TRACK, type GameState } from '../simulation';
import { CATASTROPHES } from '../catalogue/catastrophes';
import { GROUND_Y, artFoot } from '../art/geometry';
import { touchesView } from '../art/visibility';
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
  for (let i = 0; i < r.courseProps.length; i++) {
    const p = r.courseProps[i];
    if (!p) continue;
    const spec = traps[(s.disaster + i + 1) % traps.length];
    if (title || !spec) p.visible = false;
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
  for (let i = 0; i < RINGS.length; i++) {
    const p = r.ringSprites[i];
    const ring = RINGS[i];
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

function propShadows(r: RenderStage) {
  for (const p of r.courseProps) {
    if (!p.visible) continue;
    const radius = p.width * 0.32;
    if (touchesView(r, p.x, shadowY, radius, 3)) {
      r.shadow.ellipse(p.x, shadowY, radius, 3).fill(softShadow);
    }
  }
}

/** Test shadows on the ground independently. An airborne body can leave
 * the shot while its shadow still reaches the track. */
export function paintShadows(
  r: RenderStage,
  s: GameState,
  crash: boolean,
  ponyX: number,
) {
  r.shadow.clear();
  propShadows(r);
  if (!crash) {
    if (touchesView(r, ponyX, shadowY, 50, 9)) {
      r.shadow
        .ellipse(ponyX, shadowY, 50, 9)
        .fill({ color: 0x244237, alpha: 0.18 });
    }
    return;
  }
  if (!s.wreck) return;
  for (const b of s.wreck.bodies) {
    if (b.y <= -400) continue;
    const radius = Math.max(8, b.w * 0.42);
    if (!touchesView(r, b.x, shadowY, radius, 5)) continue;
    const alpha = (1 + Math.min(0, b.y) / 400) * 0.18;
    r.shadow.ellipse(b.x, shadowY, radius, 5).fill({ color: 0x223a30, alpha });
  }
}
