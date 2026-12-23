import { gout } from '../../acts/crossing';
import { attachProp, type Mount } from '../gallop/dentistry';
import type { AirAct } from '../../acts/receipts';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';

const tau = 2 * Math.PI;

function swell(t: number) {
  return (
    (0.12 + 0.88 * smoothStep(-0.07, 0.23, t)) * (1 - smoothStep(0.66, 1, t))
  );
}

// Hold the duck's rubber bulb against the actual rotating muzzle.
function trumpet(p: Players, rig: Mount, z: number, age: number) {
  const head = rig.ponyParts.head;
  if (!head || age < 0 || age > 0.54) return;
  const t = rig.reduced ? 0.5 : age / 0.54;
  const squeeze = rig.reduced ? 0 : Math.sin(t * 12) * Math.sin(Math.PI * t);
  const size = 80 * swell(t);
  const angle = -0.12 - 0.125 * squeeze;
  const reach = 19 + size * 0.38;
  const dx = reach * Math.cos(angle) - 16 * Math.sin(angle);
  const dy = 16 * Math.cos(angle) + reach * Math.sin(angle);
  const nose = attachProp(rig, z, head, dx, dy);
  p.print(
    'duckHorn',
    nose.x,
    nose.y,
    size,
    nose.angle + angle,
    1,
    1,
    1 + 0.21 * squeeze,
  );
}

// The snot carries the launch angle, even if the pony turns away.
// A backfiring sneeze shoots straight up the line of other passengers.
function sneeze(p: Players, a: AirAct, age: number, reduced: boolean) {
  if (age < 0 || age > 0.62) return;
  const t = reduced ? 0.32 : age / 0.62;
  const angle = a.spitRotation;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const distance = 65 + 149 * t;
  const fall = t * (t * 112 - 82);
  const x = ca * distance + 8 * sa;
  const y = sa * distance - 8 * ca + fall;
  const bulge = Math.sin(t * tau * 1.35);
  if (!reduced) {
    const count = Math.ceil(2 + 3 * p.density);
    for (let i = 1; i <= count; i++) {
      const v = 12 + i * 5 + 24 * t;
      const d = Math.sin(4.1 * i) * 29 * t;
      p.strip(
        x - ca * v - sa * d,
        y - sa * v + ca * d,
        7 + i * 2,
        3.5,
        angle + i * 0.07,
        0xdfff39,
        swell(t) * 0.86,
      );
    }
  }
  p.print(
    'snotRocket',
    x,
    y,
    69 * swell(t),
    angle + 0.23 * bulge,
    1,
    1,
    1 - 0.17 * bulge,
  );
}

// Before the bite, winding hard lets the little devil out. Afterwards
// the brain itself can gallop a lap. Hold the original guest for its orbit.
// Contract the orbit as it comes back in. Never cross the pony's eyes.
function bolt(p: Players, age: number, reduced: boolean, intact: boolean) {
  if (age < 0 || age >= 0.78) return;
  const t = reduced ? 0.35 : age / 0.78;
  const a = -0.8 + tau * (1 - t);
  const spread = Math.sin(Math.PI * t);
  const x = (82 + 49 * spread) * Math.cos(a);
  const y = (72 + 51 * spread) * Math.sin(a);
  const feet = Math.sin(t * tau * 4);
  const side = Math.sin(a) > 0 ? 1 : -1;
  const size = 63 * swell(t);
  const key = p.gentle ? 'hoofsAngel' : intact ? 'littleShit' : 'brainRunner';
  p.print(
    key,
    x,
    y + feet * 4,
    size,
    side * Math.cos(a) * 0.34 + feet * 0.14,
    1,
    side,
    1 + feet * 0.11,
  );
}

/** Draw both hands independently. Older poses have no impulse receipts. */
export function heckleInFlight(
  p: Players,
  rig: Mount,
  s: GameState,
  z: number,
) {
  const a = s.airAct;
  if (!a) return;
  const { phaseTime: t } = s;
  const intact =
    (s.contentVersion ?? 0) >= 11 && (rig.reduced || a.brainAt < gout.rise);
  bolt(p, t - a.brainAt, rig.reduced, intact);
  if (a.wing === 'honk') trumpet(p, rig, z, t - a.wingAt);
  sneeze(p, a, t - a.spitAt, rig.reduced);
}
