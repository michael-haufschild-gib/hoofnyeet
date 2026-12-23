import type { Action } from '../game-state';
import type { CrashFrame } from '../catalogue/wreck';

type Tap = Pick<PointerEvent, 'clientX' | 'clientY'>;
type Field = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
type Point = { x: number; y: number };
type View = { w: number; h: number };

function position(tap: Tap, canvas: Field, view: View) {
  return {
    x: ((tap.clientX - canvas.left) * view.w) / canvas.width,
    y: ((tap.clientY - canvas.top) * view.h) / canvas.height,
  };
}

interface Part {
  isRenderable: boolean;
  texture: { width: number; height: number };
  worldTransform: { applyInverse(point: Point): Point };
}

interface RollingView extends View {
  anatomy: { contains(point: Point): boolean };
  bodySprites: ReadonlyMap<number, Part>;
}

function touches(part: Part | undefined, point: Point) {
  if (!part?.isRenderable) return false;
  const { x, y } = part.worldTransform.applyInverse(point);
  const { width, height } = part.texture;
  return (x / width) ** 2 + (y / height) ** 2 <= 0.25;
}

/** Empty space follows the pad on that side. A direct hit follows the
 * displayed pony across the split, including the enlarged rolling face. */
export function rollingAction(
  tap: Tap,
  canvas: Field,
  view: RollingView,
  wreck: CrashFrame,
): Action {
  const point = position(tap, canvas, view);
  if (point.x < view.w / 2) return 'primary';
  const { headId, tumble, bodies } = wreck;
  const hit = (id?: number) =>
    id !== undefined && touches(view.bodySprites.get(id), point);
  if (hit(headId) || view.anatomy.contains(point)) return 'primary';
  const torso =
    tumble?.bones.ribs ?? bodies.find((b) => b.part === 'torso')?.id;
  return hit(torso) ? 'primary' : 'secondary';
}

interface Picture {
  action?: Action;
  front: { visible: boolean };
  dial?: { visible: boolean };
  bubble: { visible: boolean; x: number; y: number; scale: { x: number } };
  cue: {
    visible: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
  };
}

function invitation(text: string): Action | undefined {
  if (text === 'HONK!') return 'primary';
  if (text === 'ROLL!' || text === 'EYE ROLL!') return 'secondary';
  return;
}

function legacyAction({ dial, cue }: Picture) {
  if (dial?.visible) return 'secondary';
  return cue.visible ? invitation(cue.text) : undefined;
}

/** The displayed pose wins even when its moving bubble crosses the middle.
 * Coordinates are logical canvas pixels, independent of CSS and framebuffer DPR. */
export function guestAction(
  tap: Tap & Pick<PointerEvent, 'button'>,
  canvas: Field,
  view: View,
  picture: Picture,
): Action | undefined {
  const { front, bubble, cue, dial, action } = picture;
  if (tap.button !== 0 || !front.visible || !bubble.visible) return;
  const move = action ?? legacyAction(picture);
  if (!move) return;
  const { x, y } = position(tap, canvas, view);
  const radius = Math.max(26, bubble.scale.x * (dial?.visible ? 75 : 57)) + 6;
  if ((x - bubble.x) ** 2 + (y - bubble.y) ** 2 <= radius ** 2) return move;
  if (
    cue.visible &&
    Math.abs(x - cue.x) <= cue.width * 0.5 + 5 &&
    Math.abs(y - cue.y) <= cue.height * 0.5 + 8
  )
    return move;
  return;
}
