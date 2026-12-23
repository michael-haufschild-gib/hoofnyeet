import type { Playbill } from '../../acts/casting';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/staging';
import { highNote } from '../../catalogue/encores/chorus';
import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { OperaPose } from './blocking';

/** The wing for everybody else. Wrecks pile up on the left as well, so a
 * singer over there would spend the whole aria behind a church. */
export const WING = -1;

/** Block the backing singer relative to the act playing beside her. */
export function conduct(
  p: OperaPose,
  shot: ArcadeShot,
  w: CrashFrame,
  bill?: Playbill,
  seed = 0,
) {
  const rise = p.entry;
  if (rise === undefined) return;
  const tall = p.tall;
  const room = shot.bottom - shot.top;
  const vibrato = p.voice * p.motion;
  const swing = Math.sin((w.time - rise) * 3.6 + noise(seed, 439) * 6.28);
  const solo = !!w.show?.duet;
  const seat = solo ? 1.13 : 0.92 + noise(seed, 274) * 0.21;
  p.size *= seat * (1 + vibrato * 0.12);
  const side = (0.204 + 0.098 * tall) * shot.w;
  const sway = (swing * 0.038 + 0.068 * p.voice) * p.motion * p.size;
  p.x = shot.w - side + sway * WING;
  p.y -= (0.102 - tall * 0.058) * room + p.size * 0.041 * vibrato;
  // Hats and hairdos of the guests are taller than her tiara.
  p.y = Math.max(p.y, p.size * (bill?.soloist && !solo ? 0.61 : 0.505));
  p.angle += p.motion * 0.078 * swing;
  // Even with both hands off the controls the first high C knocks
  // something out of the rafters. The next note has to clear her throat.
  const age = w.time - highNote(rise, 1);
  const swallow =
    smoothStep(0.38, 0.48, age) * (1 - smoothStep(0.59, 0.95, age));
  p.gargle = Math.max(p.gargle, swallow);
  p.wince = Math.max(p.wince, swallow);
  p.angle += WING * p.motion * 0.23 * swallow;
  const cut = w.show?.stomp;
  if (cut) {
    const exit = cut.strike ? 1 : smoothStep(0.06, 0.36, w.time - cut.at);
    p.alpha *= 1 - exit;
    p.y += exit * p.size * p.motion;
  }
}
