import { shortCut, cueAt } from '../catalogue/encores/pace';
import { Sprite, Text } from 'pixi.js';
import { TRACK, type GameState } from '../simulation';
import { worldById } from '../content';
import { SHOULDER } from '../art/running-lane';
import { GROUND_Y } from '../art/geometry';
import { trampolineInView } from '../art/trampoline';
import { touchesView } from '../art/visibility';
import { terrainTexture } from './textures';
import type { CrashFrame } from '../crash';
import type { RenderStage } from './layers';

/** The prop-and-rope state a landing leaves behind once the pony stops. */
type Aftermath = NonNullable<CrashFrame['aftermath']>;

/** Adds one course sign in world coordinates, retained for the whole session. */
function courseSign(
  r: RenderStage,
  text: string,
  x: number,
  y: number,
  size = 20,
  color = '#315343',
) {
  const t = new Text({
    text,
    style: {
      fontFamily: 'Lilita One',
      fontSize: size,
      fill: color,
      stroke: { color: '#fff6d8', width: 3 },
      align: 'center',
    },
  });
  t.anchor.set(0.5);
  t.position.set(x, y);
  r.decor.addChild(t);
  r.labels.push(t);
}

/**
 * Creates the course signage once and reuses it for every later course.
 *
 * The wording never varies by world, and re-rasterising resident text costs a
 * visible stall, so a second call does nothing.
 */
export function prepareCourseLabels(r: RenderStage) {
  // These signs have the same wording in every world.
  if (r.labels.length) return;
  courseSign(r, 'NO REFUNDS BEYOND THIS POINT', 580, 65, 14);
  for (let i = 1; i < 16; i++)
    courseSign(r, `${i * 100} m`, TRACK.trampoline + i * 1000, 45, 17);
}

/**
 * Tiles the ground strip across the visible span, growing the pool only when a
 * wider viewport or a lower zoom needs another tile.
 *
 * `left` is the world x of the left screen edge, already padded.
 */
export function paintTerrain(r: RenderStage, s: GameState, left: number) {
  const texture = terrainTexture(r, s.world);
  // Warm the unbatched track on the first draw, including after context loss.
  const warm = r.terrainTiles[0]?.texture !== texture;
  const tileCount = Math.ceil((r.w + 64) / r.zoom / 1024) + 1;
  while (r.terrainTiles.length < tileCount) {
    const tile = new Sprite();
    r.terrainTiles.push(tile);
    r.terrain.addChild(tile);
  }
  // The tile already has an opaque floor. Extend it only where a wide
  // camera sees below the print, overlapping by one CSS pixel at the join.
  const top = GROUND_Y - SHOULDER;
  const height = 360;
  const depth = height - SHOULDER - 1 / r.zoom;
  r.groundBase.position.set(left, GROUND_Y + depth);
  r.groundBase.scale.set(
    (r.w + 64) / r.zoom,
    Math.max(1, r.h / r.zoom - depth),
  );
  r.groundBase.tint = worldById(s.world).ground;
  // Keep the seam measurable below the shaken viewport, with two pixels of bleed.
  r.groundBase.renderable =
    warm || r.world.y + r.groundBase.y * r.zoom <= r.h + 2;
  for (let i = 0; i < r.terrainTiles.length; i++) {
    const p = r.terrainTiles[i];
    p.visible = i < tileCount;
    if (!p.visible) continue;
    p.texture = texture;
    p.position.set(Math.floor(left / 1024) * 1024 + i * 1024, top);
    p.width = 1024;
    p.height = height;
  }
}

/**
 * Counter-scales the course signs so they stay readable at any zoom, and lifts
 * them clear of the runway story and crash commentary.
 *
 * Only distance markers survive the launch; the instructional signs belong to
 * the run-up and are hidden once the pony is airborne.
 */
export function layoutLabels(
  r: RenderStage,
  s: GameState,
  title: boolean,
  groundY: number,
) {
  const markerScale = Math.min(1.25 / r.zoom, Math.max(1, 0.55 / r.zoom));
  for (const label of r.labels) {
    const distanceMarker = /^\d/.test(label.text);
    label.scale.set(markerScale);
    label.y = Math.min(
      distanceMarker ? 45 : 65,
      (r.h - r.captionInset - groundY - 10) / r.zoom - label.height / 2,
    );
    label.visible =
      !title &&
      (distanceMarker || !s.launched) &&
      touchesView(r, label.x, label.y, label.width / 2, label.height / 2);
  }
}

/** A landing and its wreck marks never overlap a flight. The jumping
 * frame and personal best can still share the track with the contrails. */
export function beginTrack(
  r: RenderStage,
  s: GameState,
  left: number,
  time: number,
) {
  const shared =
    s.phase === 'flight' &&
    (bestMarkerX(r) !== undefined ||
      (!!r.gnashers && trampolineInView(s, r.reduced, r)));
  r.track.begin(s, left, left + (r.w + 64) / r.zoom, time, r.reduced, shared);
}

/** Marks where the flight ended, which a failed run never earns. */
export function paintLanding(r: RenderStage, s: GameState, crash: boolean) {
  const label = r.landingLabel;
  if (!crash || s.failed) {
    label.visible = false;
    return;
  }
  // Show where the jump ended while kicks and rebounds extend the total.
  const x = s.impactX;
  if (touchesView(r, x, GROUND_Y - 19 / r.zoom, 3 / r.zoom, 30 / r.zoom)) {
    r.track
      .moveTo(x, GROUND_Y + 8 / r.zoom)
      .lineTo(x, GROUND_Y - 46 / r.zoom)
      .stroke({ color: 0xfff8e8, width: 5 / r.zoom })
      .moveTo(x, GROUND_Y + 8 / r.zoom)
      .lineTo(x, GROUND_Y - 46 / r.zoom)
      .stroke({ color: 0xc96040, width: 2 / r.zoom });
  }
  label.text = `JUMP · ${(s.flightDistance ?? s.distance).toFixed(1)} m`;
  label.scale.set(1 / r.zoom);
  label.position.set(x + 8 / r.zoom, GROUND_Y - 46 / r.zoom);
  // The caption is left aligned. Its trailing digits can outlive the pole.
  const w = label.width / 2,
    h = label.height / 2;
  label.visible = touchesView(r, label.x + w, label.y + h, w, h);
}

/** Draws the finish-line tape either still strung or snapped in two. */
function paintFence(r: RenderStage, after: Aftermath) {
  const x = after.anchorX;
  if (!touchesView(r, x, -121, 98, 21)) return;
  if (after.active)
    r.track
      .moveTo(x - 95, -138)
      .quadraticCurveTo(x, -118, x + 95, -138)
      .stroke({ color: 0x514840, width: 3 });
  else {
    r.track
      .moveTo(x - 95, -138)
      .lineTo(x - 13, -105)
      .stroke({ color: 0x514840, width: 3 });
    r.track
      .moveTo(x + 95, -138)
      .lineTo(x + 13, -105)
      .stroke({ color: 0x514840, width: 3 });
  }
  r.track.roundRect(x - 5, -139, 10, 20, 3).fill(0xe8b84f);
}

/** Draws the attraction beam below a live magnet, with rungs rising through it. */
function paintMagnetField(
  r: RenderStage,
  wreck: CrashFrame,
  time: number,
  after: Aftermath,
) {
  const magnet = wreck.bodies.find((body) => body.id === after.propId);
  if (!magnet) return;
  const bottom = Math.max(magnet.y + 170, wreck.focusY + 65);
  // A high magnet's last ring can span more than the cone below it.
  const height = bottom - magnet.y;
  const reach = Math.max(135, 49 + height * 0.2);
  if (!touchesView(r, magnet.x, magnet.y + height / 2, reach, height / 2 + 9))
    return;
  r.track
    .poly([
      magnet.x - 32,
      magnet.y + 24,
      magnet.x + 32,
      magnet.y + 24,
      magnet.x + 135,
      bottom,
      magnet.x - 135,
      bottom,
    ])
    .fill({ color: 0x9cffe8, alpha: 0.18 + Math.sin(time * 8) * 0.04 });
  for (let i = 0; i < 4; i++) {
    const y =
      magnet.y +
      60 +
      ((time * 85 + i * 47) % Math.max(80, bottom - magnet.y - 60));
    r.track
      .ellipse(magnet.x, y, 48 + (y - magnet.y) * 0.2, 7)
      .stroke({ color: 0xc9fff4, width: 2, alpha: 0.4 });
  }
}

/** Draws whichever landing prop is still on stage once the pony settles. */
export function paintAftermath(
  r: RenderStage,
  s: GameState,
  time: number,
  crash: boolean,
) {
  const wreck = s.wreck;
  const after = wreck?.aftermath;
  if (!crash || !wreck || !after) return;
  if (after.id === 'fence' && wreck.time >= cueAt(4.2, shortCut(wreck.show)))
    paintFence(r, after);
  if (after.id === 'accordion' && after.active)
    paintMagnetField(r, wreck, time, after);
}

function bestMarkerX(r: RenderStage) {
  if (r.best <= 0) return;
  const x = TRACK.trampoline + r.best * 10;
  return touchesView(r, x + 22, -70, 25, 73) ? x : undefined;
}

/** Plants the personal-best flag, which an unplayed save has not earned. */
export function paintBestMarker(r: RenderStage) {
  const x = bestMarkerX(r);
  if (x === undefined) return;
  r.track
    .moveTo(x, GROUND_Y)
    .lineTo(x, -140)
    .stroke({ color: 0xffce58, width: 4 })
    .poly([x, -140, x + 45, -125, x, -110])
    .fill(0xffce58);
}
