import { lift, type Link } from '../../catalogue/encores/link';
import type { CrashFrame } from '../../catalogue/wreck';
import type { Players } from '../gear/players';

function pop(
  player: Players,
  l: Link,
  age: number,
  size: number,
  x: number,
  w: CrashFrame,
) {
  if (age < 0 || age > 0.43 || !l.streak) return;
  const y = w.focusY;
  const t = age / 0.43;
  const opacity = Math.min(1, (1 - t) * 3);
  for (let i = 0; i < Math.min(2 + l.streak, 6); i++) {
    const f = (i % 2 ? -1 : 1) * (0.18 + i * 0.156);
    player.print(
      'tooth',
      x + size * f * (1.4 + t),
      y - size * (1.3 + Math.sin(t * 2.7 + i * 0.21)),
      size * 0.68,
      t * f * 8,
      opacity,
      1,
      1,
      0xffd123,
    );
  }
  if (w.tumble) return;
  player.print(
    'crown',
    x,
    y - size * (1.72 + Math.sin(t * 2.6)),
    size * 1.54,
    -0.12,
    opacity,
  );
}

function winged(
  player: Players,
  l: Link,
  t: number,
  size: number,
  x: number,
  y: number,
) {
  const strength = lift(t);
  if (strength < 0.08) return;
  const wide = (l.caught ? 1.22 : 1) * size * strength;
  const flap = Math.sin(26 * t);
  const bounce = y - size * (1.01 + strength * 0.49);
  for (const s of [-1, 1]) {
    player.print(
      s < 0 ? 'wing-left' : 'wing-right',
      x + wide * 0.54 * s,
      bounce - wide * 0.19,
      wide * 0.78,
      flap * s * 0.64,
      strength,
    );
  }
  player.print(
    'tooth',
    x,
    bounce,
    wide * 1.19,
    0.14 * flap,
    strength,
    1,
    1,
    l.caught ? 0xffc327 : 0xffef6f,
  );
}

function shoes(player: Players, w: CrashFrame, size: number, u: number) {
  const y = w.focusY;
  for (const side of [-1, 1]) {
    player.print(
      'magnetic-horseshoe',
      w.focusX + side * size * (1.29 + u),
      y + size * (0.47 - u),
      size * (0.8 + u * 0.52),
      side * (0.49 + u * 2.1),
      1 - u * u,
      1,
      1,
      0xffde4e,
    );
  }
}

function still(reduced: boolean, age: number) {
  return reduced && age >= 0 && age < 0.43 ? 0.21 : age;
}

/** The tooth from the trampoline flaps up beside a good lift. Gold teeth
 * mark the hand-off, with the old crown only on the smaller rider. */
export function toothFairy(
  player: Players,
  w: CrashFrame,
  zoom: number,
  reduced: boolean,
) {
  const link = w.show?.link;
  if (!link) return;
  const t = w.time - link.at;
  const beat = reduced ? 0.4 : t;
  if (t < 0 || t > 1.28) return;
  const size = Math.min(121, Math.max(27, 37 / zoom));
  const x = w.focusX - size * 1.41;
  const y = w.focusY;
  if (link.fired !== undefined) {
    const age = w.time - link.fired;
    pop(player, link, still(reduced, age), size, x, w);
    return;
  }
  if (link.caught && t < 0.195) shoes(player, w, size, still(reduced, t) / 0.2);
  if (w.show?.bank?.pot && t < 0.795) winged(player, link, beat, size, x, y);
}
