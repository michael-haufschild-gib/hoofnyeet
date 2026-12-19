import { RenderLayer, type Container } from 'pixi.js';
import type { CrashSkin } from './crash-skin';
import { lastBoost, THRUST_RISE } from '../../catalogue/encores/banking';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { jawSize } from '../../art/optics';
import type { WorldView } from '../../art/visibility';

interface Portrait extends WorldView {
  hudInset: number;
  captionInset: number;
  reduced: boolean;
}

interface Cast {
  bodySprites: ReadonlyMap<number, CrashSkin>;
  crashHeadwear: { view: Container };
  jet?: { view: Container };
  riot?: { apron: Container };
}

function pulse(age: number, peak: number, end: number) {
  return smoothStep(0, peak, age) * (1 - smoothStep(peak, end, age));
}

// The free hand can interrupt the cheeks at any point, but the second
// half of a paid jet still pulls the mane forward. Use the same clock as
// the motor so the recoil is visible before reaching top speed.
function react(head: CrashSkin, w: CrashFrame) {
  const a = w.show?.antics;
  if (!a) return;
  const jab = pulse(w.time - a.punchAt, 0.092, 0.31);
  const puff = pulse(w.time - a.gasAt, 0.115, 0.38);
  const boost = w.show?.bank && lastBoost(w.show.bank);
  const age = w.time - (boost?.at ?? -2);
  const inhale = pulse(age, THRUST_RISE * 0.33, THRUST_RISE * 0.71);
  const fire = pulse(age - 0.14, THRUST_RISE - 0.14, 0.5);
  const bounce = pulse(w.time - (w.show?.lastTap?.at ?? -2), 0.098, 0.34);
  const squash = 0.23 * inhale + 0.13 * bounce - 0.086 * fire;
  // Both hands can fire during the same jet. Keep a single flinch
  // instead of multiplying three stretches through another collision.
  head.scale.x *=
    1 - Math.min(0.22, squash - 0.11 * puff + 0.09 * jab - 0.064 * fire);
  head.scale.y *= 1 + Math.min(0.22, squash + 0.16 * puff + 0.11 * jab);
  head.rotation += 0.28 * jab - 0.14 * puff - 0.18 * fire;
}

/** A severed jaw is a tiny target after the camera pulls out. Give
 * the actual sprite a readable width, never a second face. The hat is
 * fitted afterwards. One new pose starts from the original atlas size. */
export function dressJaw(r: Portrait, w: CrashFrame, head: CrashSkin) {
  if (!w.show?.antics) return;
  const available = r.h - r.hudInset - r.captionInset;
  const minimum = jawSize(r.w, available);
  const gain = Math.max(
    1,
    minimum /
      (Math.max(
        1,
        head.texture.width * head.scale.x,
        head.texture.height * head.scale.y,
      ) *
        r.zoom),
  );
  head.scale.set(head.scale.x * gain, head.scale.y * gain);
  if (!r.reduced) react(head, w);
}

function piece(r: Cast, id?: number) {
  return id === undefined ? undefined : r.bodySprites.get(id);
}

/** The physical head and its costume pierce the torn wallpaper. The
 * hands, body and jet follow through the hole. They remain children of
 * the original stage for transforms, hit positions and scene teardown. */
export class Breakout extends RenderLayer {
  private face?: CrashSkin;
  private driver?: CrashSkin;
  private open = false;

  constructor() {
    super({ sortableChildren: true });
  }

  // Changing a render layer forces a new Pixi instruction set. Rebind
  // only on a real handoff, the edge of a tear or a scene transition.
  follow(r: Cast, w: CrashFrame | null, hole: boolean, bow: Container) {
    const live = w?.show?.antics && !w.show.stomp?.strike ? w : null;
    const head = piece(r, live?.headId);
    const open = !!live && hole;
    const body = open ? piece(r, live?.focusId) : undefined;
    if (this.face === head && this.open === open && this.driver === body)
      return;
    this.face = head;
    this.driver = body;
    this.open = open;
    this.detach(...this.renderLayerChildren);
    if (open) this.charge(r, body);
    // Keep the spring above the crowd and behind the face and its hat.
    else if (head) this.attach(bow);
    if (head) this.attach(head, r.crashHeadwear.view);
  }

  private charge(r: Cast, body?: CrashSkin) {
    if (r.jet) this.attach(r.jet.view);
    if (r.riot) this.attach(r.riot.apron);
    if (body) this.attach(body);
  }
}
