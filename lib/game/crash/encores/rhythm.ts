import type { Link } from '../../catalogue/encores/link';
import {
  jumpLink,
  spendLink,
  plant,
  runOut,
} from '../../catalogue/encores/link';
import { SCALE, type CrashStage } from '../stage';
import type { CarnageLog } from '../log';
import type { Action } from '../../game-state';

/** Sample before the rebound changes the velocity or a guest arrives.
 * A low roll counts as a catch even with a large possessed body. */
export function followThrough(stage: CrashStage, action: Action, last?: Link) {
  if (action === 'secondary') return last && spendLink(last, stage.elapsed);
  const body = stage.focus;
  const piece = stage.pieces.get(body.handle);
  const radius = piece
    ? Math.min(2.5, (Math.max(piece.w, piece.h) * 0.418) / SCALE)
    : 1;
  const height = -body.translation().y - radius;
  return jumpLink(last, stage.elapsed, plant(height, body.linvel().y));
}

/** A tiny grace note announces the crest even if something landed
 * on the horse on the way up. Linked payments have their own answer. */
export function upstroke(log: CarnageLog, stage: CrashStage, link: Link) {
  const p = stage.focus.translation();
  if (link.fired === undefined) {
    if (link.caught) log.emit('tooth-plink', p.x * SCALE, p.y * SCALE, 0.57);
  } else if (link.streak) {
    log.emit(
      link.streak >= 3 ? 'ring' : 'coin',
      p.x * SCALE,
      p.y * SCALE,
      0.79,
    );
  }
}

/** Banking at the crest gives a quicker kick and, at speed, a longer
 * plateau. The last four bounces lose traction even on the perfect board. */
export function transfer(time: number, link?: Link) {
  const timing = link?.strength ?? 0;
  const late = runOut(time);
  const length = Math.min(4, link?.streak ?? 0);
  const snap = link?.caught ? 0.085 : 0;
  const drive = 1 + timing * (0.155 + length * 0.052 + snap);
  return {
    force: drive * (1 - 0.295 * late + 0.095 * late * timing),
    taper: 0.43 - timing * (0.065 + length * 0.011),
  };
}

const bursts = [
  'THE OTHER END OF THE HORSE IS NOW IN CHARGE.',
  'YOUR SPLEEN HAS OVERTAKEN YOU.',
  'THE LEGS ARE COMING BY POST.',
  'WIND IN HIS HAIR. BOTH ENDS.',
  'THE GEARS ARE MADE OF TEETH.',
  'SOME ASSEMBLY REQUIRED.',
  'WE’VE LOST THE REAR PASSENGER.',
  'THE COLON HAS RIGHT OF WAY.',
  'I CAN SEE MY HOUSE FROM INSIDE ME.',
  'THE BOWELS ARE IN SPORT MODE.',
  'A NEW PERSONAL WORST.',
  'IF FOUND, PLEASE RETURN MY BOTTOM.',
  'RUMPS DON’T USUALLY MAKE THAT NOISE.',
];
const hits = [
  'RIGHT IN THE SWEET SPOT.',
  'ONE GOOD TURN DESERVES A COLON.',
  'HITTING ALL THE RIGHT ORGANS.',
  'TOO FAST FOR THE X-RAY.',
  'THE BACK END HAS CAUGHT THE FRONT.',
  'A BEAUTIFUL PAIR.',
  'A LITTLE LOWER AND HE’D BE A GELDING.',
  'THE SPEED LIMIT HAS RESIGNED.',
  'ANOTHER ONE RIGHT IN THE FUNNY BONE.',
  'HOOF, LINE AND SPHINCTER.',
  'MADE THE CUT. WHERE’S THE REST?',
];

/** Advance by strokes, not render frames. Never consume the cast's random stream. */
export function verdict(seed: number, bounces: number, link?: Link) {
  const lines = link?.streak ? hits : bursts;
  return lines[((seed >>> 0) + bounces * 3) % lines.length] ?? 'TALLY HO!';
}
