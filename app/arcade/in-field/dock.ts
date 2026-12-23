import { besideFace, type ArcadeShot } from '@/lib/game/crew/sightlines';

// Half the widest binding in em, including the outline and entrance pop.
const HALF_LINE = 3.09;

function within(low: number, value: number, high: number) {
  return Math.max(low, Math.min(value, high));
}

/** Nobody talks over a speech balloon. Take the other side of her face, or
 * the line under the balloon when there is no other side. */
function besideSpeech(
  shot: ArcadeShot,
  place: { x: number; y: number; size: number },
) {
  const { speech, face, w, bottom } = shot;
  if (!speech || !face) return place;
  const { x, y, size } = place;
  // The usual key is one letter, not the widest one.
  const half = size * 1.9;
  const tall = size * 0.6;
  const covers =
    x + half > speech.left &&
    x - half < speech.right &&
    y + tall > speech.top &&
    y - tall < speech.bottom;
  if (!covers) return place;
  const other = face.right + (face.left - x);
  if (other > speech.right + half && other + half < w - 6)
    return { x: other, y, size };
  return { x, y: Math.min(speech.bottom + size * 1.1, bottom - tall), size };
}

function activePrompt(shot: ArcadeShot, size: number, gap: number) {
  if (!shot.face) return;
  // At full zoom, even a long key fits beside the horse within 280px.
  // Cap once per viewport so each tug on her neck doesn't reflow the text.
  const limit =
    shot.w >= shot.h ? 36 : Math.min(30, Math.max(18, Math.floor(shot.h / 19)));
  const font = Math.min(size, limit);
  const place = besideFace(shot, gap, HALF_LINE * 2 * font, font * 1.12);
  if (!place) return;
  const { x, y, fit } = place;
  return besideSpeech(shot, { x, y, size: Math.floor(font * fit) });
}

function flightLine(shot: ArcadeShot, initial: number) {
  if (shot.w < 660 || shot.w <= shot.h || !shot.face) return;
  // The HUD has distance at the left edge and Pause at the right.
  // Keep the key in that gap throughout a roll. Chasing the rotating
  // face used to move the word twice across the horse in one turn.
  const size = Math.min(initial, 36);
  const inset = size * HALF_LINE + 10;
  const scale = Math.min(1.2, shot.w / 560, shot.h / 405);
  const right = 0.74 * shot.w - 153 * scale - inset;
  const metres = 5.1 * within(29, shot.h * 0.054, 54);
  if (metres + inset > right) return;
  const x = within(metres + inset, shot.x, right);
  const reach = Math.sqrt(Math.max(0, 272 ** 2 - (x - shot.x) ** 2));
  const y = Math.max(size * 0.88 + 12, shot.y - reach);
  const face = shot.face;
  if (
    y + size * 0.7 < face.top - 6 ||
    x + inset < face.left ||
    x - inset > face.right
  )
    return { x, y, size };
  return;
}

/** One line near the actor. Bound the widest supported key in advance so
 * the render loop can position it without measuring the DOM. */
export function promptDock(
  shot: ArcadeShot,
  ground: boolean,
  airborne = false,
) {
  const { w, h, top, bottom, x, y } = shot;
  const size = Math.floor(
    Math.min(72, w / 7.1, Math.max(26, Math.min(w * 0.047, h * 0.099))),
  );
  // Leave the attacking mouth and trailing guts free in landscape.
  const line = airborne && flightLine(shot, size);
  if (line) return line;
  const far = Math.max(8, Math.min(w / 2 - 8, size * HALF_LINE));
  const head = size * 0.69 + 3;
  const ring = within(
    47,
    Math.max((shot.loupe ?? 0) + 7, (shot.subjectZoom ?? shot.zoom) * 78),
    103,
  );
  const gap = ring + (ground ? 17 : 5);
  const active = activePrompt(shot, size, gap);
  if (active) return active;
  const high = top + head + 6;
  const low = bottom - head - 4;
  // The starred arrow is 140 world units above the saddle. Keep the
  // command over its tail where the HUD leaves room for both.
  const headroom = ground
    ? Math.max(gap, Math.min(y - head - high, 145 * shot.zoom + 8))
    : gap;
  const above = y - headroom - head;
  const below = y + gap + head;
  const left = within(far + 8, x, w - far - 8);
  if (above >= high) return { x: left, y: Math.min(low, above), size };
  if (below <= low) return { x: left, y: Math.max(high, below), size };
  // A short landscape window only has room beside the subject.
  const direction = x > w / 2 ? -1 : 1;
  const room = (Math.max(w - x, x) - gap - 11) / (2 * HALF_LINE);
  const small = Math.floor(Math.min(size, Math.max(15, room)));
  return {
    x: within(
      small * HALF_LINE + 8,
      x + direction * (gap + small * HALF_LINE),
      w - small * HALF_LINE - 8,
    ),
    y: within(high, y, low),
    size: small,
  };
}
