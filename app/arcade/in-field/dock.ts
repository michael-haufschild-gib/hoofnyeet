import { besideFace, type ArcadeShot } from '@/lib/game/crew/sightlines';

// Half the widest binding in em, including the outline and entrance pop.
const HALF_LINE = 3.09;

function within(low: number, value: number, high: number) {
  return Math.max(low, Math.min(value, high));
}

function activePrompt(shot: ArcadeShot, size: number, gap: number) {
  if (!shot.face) return;
  // At full zoom, even a long key fits beside the horse within 280px.
  // Cap once per viewport so each tug on her neck doesn't reflow the text.
  const limit = shot.w >= shot.h ? 51 : Math.max(18, Math.floor(shot.h / 19));
  const font = Math.min(size, limit);
  const place = besideFace(shot, gap, HALF_LINE * 2 * font, font * 1.12);
  if (!place) return;
  return { x: place.x, y: place.y, size: Math.floor(font * place.fit) };
}

/** One line near the actor. Bound the widest supported key in advance so
 * the render loop can position it without measuring the DOM. */
export function promptDock(shot: ArcadeShot, ground: boolean) {
  const { w, h, top, bottom, x, y } = shot;
  const size = Math.floor(
    Math.min(72, w / 7.1, Math.max(26, Math.min(w * 0.047, h * 0.099))),
  );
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
