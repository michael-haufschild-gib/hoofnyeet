import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { survivor } from './cast';
import { ENTRANCE, type Flight } from './flight';
import { pileup } from './pileup';
import { exhaust } from './exhaust';

const costumes = [
  'crown',
  'party-cone',
  'bowler',
  'helmet',
  'quackProp',
] as const;

function wings(
  p: Players,
  f: Flight,
  size: number,
  tilt: number,
  dive: number,
) {
  const flap = Math.sin(f.time * 21) * (0.88 - 0.54 * dive);
  const lift = flap + 0.49 * dive;
  for (let side = -1; side <= 1; side += 2) {
    // Rotate around the socket at the bottom of the feather, not its centre.
    const angle = tilt + side * lift;
    const sx = f.x + 27 * size * side;
    const sy = f.y + (25 + side * tilt * 19) * size;
    const arm = 23 * size;
    const x = sx + arm * (side * Math.cos(angle) + Math.sin(angle));
    const y = sy + arm * (side * Math.sin(angle) - Math.cos(angle));
    p.print(
      side < 0 ? 'porkchopWing' : 'quackWing',
      x,
      y,
      67 * size,
      angle,
      1,
      -side,
    );
  }
}

function chase(p: Players, f: Flight, size: number, dive: number) {
  if (dive <= 0) return;
  const turn = Math.atan2(f.landY, f.landX + 57);
  const dx = Math.cos(turn);
  const dy = Math.sin(turn);
  const width = (116 + 27 * Math.sin(f.time * 39)) * size;
  const plume = 92 * size;
  p.print('muleJet', f.x - plume * dx, f.y - plume * dy, width, turn, dive);
  const rush = smoothStep(0.56, 1, dive);
  if (!rush) return;
  const streaks = p.density < 0.5 ? 2 : 3;
  for (let i = 0; i < streaks; i++) {
    const k = (f.time * 3.8 + i * 0.29) % 1;
    const drift = (77 + 120 * k) * size;
    const side = (i % 2 ? -1 : 1) * (32 + 8 * i) * size;
    p.strip(
      f.x - drift * dx - side * dy,
      f.y - drift * dy + side * dx,
      77 * size,
      4,
      turn,
      i % 2 ? 0xffde22 : 0xffffff,
      rush * (1 - k),
    );
  }
}

/** Anchor the survivor, hat, flapping wings, tow line and burning cart
 * to one seat. A squashed passenger keeps both the hat and the fuse. */
export function courier(p: Players, f: Flight) {
  const { seed, time, x, y, drop, wind, kick, strike } = f;
  const hat =
    costumes[Math.floor(noise(seed, 843) * costumes.length)] ?? 'bowler';
  const arrival = smoothStep(ENTRANCE, ENTRANCE + 0.35, time);
  const dive = smoothStep(0, 0.42, drop);
  const size =
    (0.9 + 0.12 * arrival + 0.32 * dive) *
    (1 - 0.67 * smoothStep(0.68, 1, drop));
  const tilt =
    0.13 * Math.sin(9 * time) +
    0.23 * strike -
    0.42 * kick -
    0.26 * wind +
    dive * 0.27;
  const seatX = x - size * 26 * Math.sin(tilt);
  const seatY = y + size * 19 * Math.cos(tilt);
  const squash = 1 - strike * 0.23 + kick * 0.1;
  const headX = x + size * (23 * Math.sin(tilt) - 7);
  const headY = y - size * (26 * squash + 4 * Math.sin(time * 15));
  exhaust(p, f, size, dive);
  chase(p, f, size, dive);
  wings(p, f, size, tilt, dive);
  pileup(p, f);
  if (hat === 'helmet')
    p.print('jetpack', seatX - 33 * size, seatY, size * 95, 0.73 + tilt);
  p.print('tnt', seatX + 6 * size, seatY, 96 * size, tilt, 1, 1, squash);
  if (hat === 'party-cone')
    p.print(
      'swimring',
      seatX,
      seatY + 38 * size,
      88 * size * (1 - dive),
      tilt,
      1,
      1,
      0.7,
    );
  p.print(
    survivor(seed, p.gentle),
    headX,
    headY,
    size * 83,
    tilt * 1.36,
    1,
    1,
    squash,
  );
  const brim = 31 * size * squash;
  const hop = 17 * kick + (hat === 'quackProp' ? 19 : 0);
  p.print(
    hat,
    headX + Math.sin(tilt) * brim,
    headY - brim - hop * size,
    size * 45,
    tilt + 0.37 * kick - 0.19,
  );
}
