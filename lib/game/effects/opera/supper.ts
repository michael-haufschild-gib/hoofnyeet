import type { ArcadeShot } from '../../crew/sightlines';
import { dessert, highNote } from '../../catalogue/encores/chorus';
import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { wings } from '../deluge/turn';
import type { Players } from '../gear/players';
import { survivor } from '../sky/cast';
import { lip, type OperaPose } from './blocking';
import { WING } from './chorus';

function inhaleGuest(p: Players, singer: OperaPose, t: number, guest: string) {
  const mouth = lip(singer);
  const size = singer.size;
  const close = smoothStep(-0.81, 0.49, t);
  const swallow = smoothStep(0.26, 0.52, t);
  const x = mouth.x + WING * size * (1 - close) * 1.96;
  const y =
    mouth.y - size * (0.53 * Math.sin(close * Math.PI) + 0.11 * (1 - close));
  const wide = size * (0.26 + 0.11 * Math.sin(close * Math.PI)) * (1 - swallow);
  const alpha = smoothStep(-0.81, -0.51, t);
  wings(p, guest, x, y, wide, t, alpha);
}

/** Keep the throw inside the picture on narrow and wide screens. */
export function plateAt(shot: ArcadeShot) {
  const tall = shot.h > shot.w;
  const size = Math.min(shot.w, shot.h, 740) * (tall ? 0.34 : 0.36);
  return {
    x: shot.w * (0.5 + WING * (tall ? 0.218 : 0.292)),
    y: shot.top + (shot.bottom - shot.top) * (tall ? 0.32 : 0.33),
    size,
  };
}

const trimmings = ['moustache', 'bowler', 'crown', 'upperPlate', 'panicEgg'];

// The same witness comes out on the second note with an involuntary
// costume change, followed by the original singer's lunch.
function cough(
  p: Players,
  singer: OperaPose,
  age: number,
  seed: number,
  guest: string,
  shot: ArcadeShot,
) {
  const mouth = lip(singer);
  const size = singer.size;
  const u = (age + 0.18) / 1.39;
  if (u <= 0 || u >= 1) return;
  const lift = Math.sin(u * Math.PI);
  const plate = plateAt(shot);
  const arrival = smoothStep(-0.18, dessert.catch, age);
  const x = mouth.x + (plate.x - mouth.x) * arrival;
  const y =
    mouth.y +
    (plate.y - mouth.y) * arrival -
    size * 0.36 * lift * (1 - arrival);
  const alpha = 1 - smoothStep(dessert.catch - 0.07, dessert.catch + 0.05, age);
  const wide =
    size * (0.12 + 0.47 * smoothStep(0, 0.31, u)) * (1 - 0.64 * arrival);
  const cap =
    trimmings[Math.floor(noise(seed, 791) * trimmings.length)] ?? 'bowler';
  const low = cap === 'moustache';
  wings(p, guest, x, y, wide, age, alpha);
  p.print(
    cap,
    x,
    y + wide * (low ? 0.27 : -0.37),
    wide * 0.7,
    WING * 0.34,
    alpha,
  );
  crumbs(p, mouth, size, u, seed, alpha);
}

function crumbs(
  p: Players,
  mouth: ReturnType<typeof lip>,
  size: number,
  u: number,
  seed: number,
  alpha: number,
) {
  const count = Math.ceil(5 + 10 * p.density);
  for (let i = 0; i < count; i++) {
    const t = u - (i + 1) * 0.022;
    if (t <= 0) break;
    const ink = i % 3 === 0 ? 'quaver' : i % 2 === 0 ? 'tooth' : 'droplet';
    const jump = 0.15 + 0.83 * noise(seed, 872 + i);
    const dx = WING * size * t * (1.52 + jump);
    const dy = size * (t * t * 1.86 - jump * Math.sin(t * Math.PI));
    p.print(
      ink,
      mouth.x + dx,
      mouth.y + dy,
      size * (0.054 + 0.14 * t),
      t * 8,
      alpha,
    );
  }
}

/** A visual call and response. The wings remain recognizable at the
 * moment of swallowing, even with the sound off and no player input. */
export function flyingLunch(
  p: Players,
  singer: OperaPose,
  seed: number,
  shot: ArcadeShot,
) {
  if (singer.entry === undefined || singer.reduced) return;
  const t = singer.time - highNote(singer.entry, 1);
  const face = survivor(seed, p.gentle);
  if (t > -0.81 && t < 0.52) inhaleGuest(p, singer, t, face);
  const second = singer.time - highNote(singer.entry, 2);
  if (second > -0.18) cough(p, singer, second, seed, face, shot);
}
