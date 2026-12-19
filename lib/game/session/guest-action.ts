import type { Action } from '../game-state';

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
  tap: Pick<PointerEvent, 'clientX' | 'clientY' | 'button'>,
  canvas: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  view: { w: number; h: number },
  picture: Picture,
): Action | undefined {
  const { front, bubble, cue, dial, action } = picture;
  if (tap.button !== 0 || !front.visible || !bubble.visible) return;
  const move = action ?? legacyAction(picture);
  if (!move) return;
  const x = ((tap.clientX - canvas.left) * view.w) / canvas.width;
  const y = ((tap.clientY - canvas.top) * view.h) / canvas.height;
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
