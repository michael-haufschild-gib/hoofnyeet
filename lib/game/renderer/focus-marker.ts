import outlines from '../../../assets/source-art/wipeouts/outlines.json';
import type { CrashSkin } from './wreck/crash-skin';
import { JUMP_MISSES } from '../catalogue/jump-miss';
import type { ArcadeCast } from '../crew/cast';
import { stageSpace } from '../art/optics';
import { Container, Graphics, type Text } from 'pixi.js';
import { artGeometry } from '../art/geometry';
import type { BodyPose, CrashFrame } from '../catalogue/wreck';
import { scoreTag, reboundRadius } from '../crew/encore';
import { strain } from './wreck/strain';
import { INK } from '../crew/ink';

const cutouts = new Map(Object.entries(outlines));

interface MarkerShot {
  bodySprites?: ReadonlyMap<number, CrashSkin>;
  reduced?: boolean;
  w: number;
  h: number;
  zoom: number;
  hudInset: number;
  captionInset: number;
  framing: { safeTop: number; loupe?: number } | null;
  world: { x: number; y: number };
  outfit: { hat: string };
  cast: Pick<ArcadeCast, 'encore' | 'follow'>;
}

/** Two paper cutouts directly behind the active sprite. The measured hull is
 * rebuilt on reskin only. Scaling the two pieces separately keeps both rims
 * readable at distant zooms without shaders, copies of the body or masks. */
class Outline extends Container {
  private readonly rim = new Graphics();
  private readonly face = new Graphics();
  private art = '';

  constructor() {
    super({ label: 'player-silhouette' });
    this.addChild(this.rim, this.face);
    this.visible = false;
  }

  private shape(art: string, contour?: number[]) {
    if (this.art === art) return;
    this.art = art;
    const polygon = contour ?? [];
    if (!contour)
      for (const [u = 0.5, v = 0.5] of artGeometry(art).hull) {
        polygon.push((u - 0.5) * 100, (v - 0.5) * 100);
      }
    this.rim.clear().poly(polygon).fill(INK.plum);
    this.face.clear().poly(polygon).fill(INK.lemon);
  }

  fit(
    body: BodyPose,
    art: string,
    zoom: number,
    depth: number,
    skin?: CrashSkin,
  ) {
    this.visible = true;
    this.alpha = body.alpha;
    this.zIndex = depth;
    const label = skin?.texture.label;
    const contour = label && cutouts.get(label);
    if (skin && label && contour) {
      this.shape(label, contour);
      this.position.copyFrom(skin.position);
      this.rotation = skin.rotation;
      this.scale.set(
        (skin.scale.x * skin.texture.width) / body.w,
        (skin.scale.y * skin.texture.height) / body.h,
      );
    } else {
      this.shape(art);
      this.position.set(body.x, body.y);
      this.rotation = body.angle;
      this.scale.set(1);
    }
    const edge = Math.min(6 / zoom, 0.32 * Math.min(body.w, body.h));
    this.rim.scale.set((body.w + 2 * edge) / 100, (body.h + 2 * edge) / 100);
    this.face.scale.set(
      (body.w + 1.2 * edge) / 100,
      (body.h + 1.2 * edge) / 100,
    );
  }
}

function tab(plate: Graphics, words: Text) {
  plate.label = 'you-tab';
  plate
    .roundRect(-46, -11, 92, 27, 13)
    .fill(INK.plum)
    .roundRect(-45, -14, 90, 26, 12)
    .fill(0xffa331)
    .stroke({ width: 3, color: INK.plum })
    .roundRect(-43.5, -12.5, 87, 21.5, 10)
    .fill(INK.lemon)
    .moveTo(-33, -10.3)
    .lineTo(-18, -10.3)
    .stroke({ color: INK.cream, width: 2, cap: 'round' });
  words.anchor.set(0.5);
  // Keep the small slanted lettering on the same raster when the backing
  // canvas changes resolution or Firefox rebuilds it after context loss.
  words.resolution = 2;
  words.style = { fontFamily: 'Lilita One', fontSize: 32, fill: INK.plum };
  words.skew.x = 0.06;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const margin = 6;
const halfWidth = 47;
const halfHeight = 17;
const tip = 12;

function clearance(
  r: MarkerShot,
  wreck: CrashFrame,
  body: BodyPose | undefined,
) {
  const extent = body ? Math.hypot(body.w, body.h) * 0.5 : 30;
  const dressed = body && body.id === wreck.headId && r.outfit.hat !== 'helmet';
  const hat = dressed ? body.h * 0.55 : 0;
  const ring = wreck.show
    ? reboundRadius(r.w, r.zoom, r.framing?.loupe) + 6
    : 0;
  return Math.max(ring, (extent + hat) * r.zoom, 10) + 6;
}

/** A single screen-space sticker with a directional tail, independent of the
 * world-space contour. Its plate and type are reused across physics frames,
 * camera zooms, replay cuts and changes of the controlled piece. */
export class FocusMarker extends Container {
  readonly outline = new Outline();
  private readonly arrow = new Graphics({ label: 'you-arrow' })
    .poly([-11, -17, 0, 0, 11, -17])
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 3, join: 'round' });
  private left = 0;
  private right = 0;
  private top = 0;
  private bottom = 0;
  private unit = 1;

  private readonly plate: Graphics;
  private readonly words: Text;

  constructor(plate: Graphics, words: Text) {
    super({ label: 'player-locator' });
    this.plate = plate;
    this.words = words;
    tab(plate, words);
    this.addChild(this.arrow, plate, words);
    this.hide();
  }

  hide() {
    this.visible = this.plate.visible = this.words.visible = false;
    this.outline.visible = false;
  }

  private available(r: MarkerShot) {
    const top = Math.max(0, r.framing?.safeTop ?? r.hudInset) + margin;
    const bottom = r.h - r.captionInset - margin;
    if (bottom - top < 30 || r.w < 100) return false;
    const scale = clamp(Math.min(r.w / 880, r.h / 500), 0.84, 1.22);
    const unit = Math.min(scale, (bottom - top) / 58, (r.w - margin * 2) / 118);
    this.unit = unit;
    this.left = margin + halfWidth * unit;
    this.right = r.w - this.left;
    this.top = top + halfHeight * unit;
    this.bottom = bottom - halfHeight * unit;
    this.plate.scale.set(unit);
    this.words.scale.set(unit * 0.5);
    this.arrow.scale.set(unit);
    return true;
  }

  private place(x: number, y: number, dx: number, dy: number) {
    const cx = clamp(
      x,
      this.left + Math.max(0, -dx) * tip * this.unit,
      this.right - Math.max(0, dx) * tip * this.unit,
    );
    const cy = clamp(
      y,
      this.top + Math.max(0, -dy) * tip * this.unit,
      this.bottom - Math.max(0, dy) * tip * this.unit,
    );
    this.plate.position.set(cx, cy);
    this.words.position.set(cx, cy - 1.5 * this.unit);
    this.arrow.position.set(
      cx + dx * (halfWidth + tip) * this.unit,
      cy + dy * (halfHeight + tip) * this.unit,
    );
    this.arrow.rotation = Math.atan2(-dx, dy);
  }

  // A centered rider can leave no lateral room on very narrow phones.
  // Let the timing callouts take the nearer line above the ring. If both
  // lines only fit on one side, stack the permanent locator outside them.
  private stack(x: number, y: number, high: number, show: boolean) {
    const above = y - this.top;
    const below = this.bottom - y;
    if (show && above >= high && below >= high)
      return this.place(x, y + high, 0, -1);
    const reach = high + (show ? 68 * this.unit : 0);
    if (above >= below) return this.place(x, y - reach, 0, 1);
    this.place(x, y + reach, 0, -1);
  }

  private positionTab(
    x: number,
    y: number,
    gap: number,
    side: boolean,
    show: boolean,
  ) {
    const far = gap + (halfWidth + tip) * this.unit;
    const high = gap + (halfHeight + tip) * this.unit;
    if (x < this.left - halfWidth * this.unit) return this.place(x, y, -1, 0);
    if (x > this.right + halfWidth * this.unit) return this.place(x, y, 1, 0);
    if (y < this.top - halfHeight * this.unit) return this.place(x, y, 0, -1);
    if (y > this.bottom + halfHeight * this.unit) return this.place(x, y, 0, 1);
    if (!side && y - high >= this.top) return this.place(x, y - high, 0, 1);
    if (x - far >= this.left) return this.place(x - far, y, 1, 0);
    if (x + far <= this.right) return this.place(x + far, y, -1, 0);
    this.stack(x, y, high, show);
  }

  private tag(r: MarkerShot, wreck: CrashFrame) {
    if (wreck.show?.bank) return;
    const receipt = scoreTag(wreck);
    // Live prompts already point at the rider. Keep the silhouette
    // and actual scores, and restore the locator in clips without controls.
    if (r.cast.follow && wreck.show && !receipt) return;
    if (!this.available(r)) return;
    return wreck.jumpMiss
      ? JUMP_MISSES[wreck.jumpMiss].label
      : (receipt ?? 'STILL YOU');
  }

  draw(
    r: MarkerShot,
    wreck: CrashFrame,
    body: BodyPose | undefined,
    art: string,
  ) {
    this.trace(wreck, body, art, r);
    const tag = this.tag(r, wreck);
    this.visible = this.plate.visible = this.words.visible = !!tag;
    if (!tag) return;
    this.words.text = tag;
    const x = r.world.x + wreck.focusX * r.zoom;
    const y = r.world.y + wreck.focusY * r.zoom;
    const gap = clearance(r, wreck, body);
    const show = !!wreck.show;
    const above = this.clearStage(r, wreck, y, gap);
    if (r.cast.follow && show) {
      this.withSignals(r, x, y, gap);
      return;
    }
    if (above) this.place(x, y - gap - (halfHeight + tip) * this.unit, 0, 1);
    else this.positionTab(x, y, gap, show || body?.part === 'torso', show);
    if (show)
      r.cast.encore.reserveTab(this.plate.x, halfWidth * this.unit, above);
  }

  private trace(
    w: CrashFrame,
    body: BodyPose | undefined,
    art: string,
    r: MarkerShot,
  ) {
    // The loose ribs need a locator. The intact animal already has a
    // unique silhouette, and a flat yellow plate betrays its collapse.
    if (
      !body ||
      (w.show?.antics && body.part === 'torso') ||
      w.tumble?.bones.ribs === body.id
    ) {
      this.outline.visible = false;
      return;
    }
    this.outline.fit(
      body,
      art,
      r.zoom,
      w.bodies.length + 1,
      w.carnage?.spill ? r.bodySprites?.get(body.id) : undefined,
    );
    const pose = !r.reduced && strain(w, body);
    if (!pose) return;
    this.outline.position.set(body.x + pose.dx, body.y + pose.dy);
    this.outline.alpha *= Math.max(0, 1 - Math.abs(pose.k) * 4.8);
  }

  private withSignals(r: MarkerShot, x: number, y: number, gap: number) {
    const reach = gap + (halfHeight + tip) * this.unit;
    const above = y - reach >= this.top && y + reach > this.bottom;
    // Both flanks are playable. Give timing first choice of the clear
    // line and point back at the controlled piece from the other side.
    if (above) this.place(x, y - reach, 0, 1);
    else this.place(x, y + reach, 0, -1);
    r.cast.encore.reserveTab(this.plate.x, halfWidth * this.unit, above);
  }

  private clearStage(r: MarkerShot, wreck: CrashFrame, y: number, gap: number) {
    return (
      !wreck.show?.surgery?.yank &&
      r.w < r.h * 1.35 &&
      stageSpace(wreck) > 0.15 &&
      y - gap - 8 > this.top
    );
  }
}
