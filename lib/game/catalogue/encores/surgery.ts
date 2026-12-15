import { RINGS, ringAt } from './banking';
import { cueAt } from './pace';
import { RHYTHM, reboundAt, STOMP_READY, type StitchUp } from '../crash-show';

const first = RHYTHM.count - 4;
const last = RHYTHM.count - 1;

/** Stitches share the green window on the last four rebounds. The sewing
 * machine must release its driver after grace and before the Stomp offer. */
export const THEATRE = {
  enter: reboundAt(first) - 1.03,
  close: STOMP_READY - 0.02,
  tail: 1.18,
};

function pit(count: number, enter: number) {
  return {
    enter,
    close: ringAt(count - 1) + RINGS.green + 0.3,
    tail: THEATRE.tail,
  };
}

const shortPit = pit(RINGS.interval, cueAt(THEATRE.enter, true));
const fullPit = pit(RINGS.count, ringAt(RINGS.count - 4) - 1.03);

/** Times in crash seconds for the first stitch, release and exit. */
export function surgeryTime(quick: boolean, compressed = false) {
  if (!quick) return THEATRE;
  return compressed ? shortPit : fullPit;
}

/** Keep the pads, field prompt and accepted inputs on the same beat. */
export function stitchCue(
  casebook: StitchUp | undefined,
  index: number,
  time: number,
  quick = false,
  compressed = false,
) {
  const count = compressed ? RINGS.interval : RINGS.count;
  const beat = quick ? index + RHYTHM.count - count : index;
  if (
    !casebook ||
    time < surgeryTime(quick, compressed).enter ||
    beat < first ||
    casebook.cutAt !== undefined
  )
    return;
  if (beat < last) return 'STITCH';
  if (beat === last && casebook.links.length) return 'YANK';
  return undefined;
}

/** The tied ends of the painted sausage, relative to its centre. The same
 * sockets serve both the spring anchors and their projected gold thread. */
export const TIES = {
  from: { x: 0.307, y: -0.178 },
  to: { x: -0.305, y: 0.103 },
};
