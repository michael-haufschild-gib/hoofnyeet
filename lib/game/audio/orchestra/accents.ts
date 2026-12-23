import { GATE } from '../../catalogue/crew';
import type { WorldId } from '../../content';
import { note, hit } from '../instruments';
import { hasTake, strike } from './percussion';
import { leadNote } from './solo';

interface Beat {
  out: Float32Array;
  root: number;
  at: number;
  off: number;
  i: number;
  bar: number;
}

const step = GATE.gap / 16;

// The sampled tray rings at D6. Repitch it to the first and fifth of
// each chord, with the return strike on the weak side of the tango.
function morgue({ out, root, at, off, i }: Beat) {
  const ratio = 2 ** ((root + 36 - 86) / 12);
  if (i === 0) strike(out, 'morgue', at, 0.482, ratio);
  if (i === 2) strike(out, 'morgue', off, 0.316, 0.75 * ratio);
  if (i % 2) note(out, 'bassoon', off, 0.127, root + 12, 0.34, -7);
}

function flume({ out, root, at, off, i, bar }: Beat) {
  if (i % 2 === 0) {
    note(out, 'steelpan', at + step, 0.115, root + 19, 0.32, 4);
    strike(out, 'flume', off, 0.91, 0.76 + 0.047 * i);
  } else if ((i + bar) % 3 === 0) {
    strike(out, 'flume', at + step, 0.72, 1.13);
    strike(out, 'flume', off + step, 0.51, 1.28);
  }
}

function aviary({ out, root, at, off, i, bar }: Beat) {
  // The third and seventh measures end with an ascending trill.
  if (i === 2 && bar % 4 === 2) {
    for (let n = 0; n < 4; n++)
      leadNote(out, 'piccolo', at + n * step, 0.08, root + 24 + 2 * n, 0.29, 2);
  }
  if (i === 3 && bar % 2)
    strike(out, 'aviary', at, 0.363, 0.67 - 0.029 * (bar % 4));
  if (i === 1) hit(out, 'block', off + step * 0.35, 0.31);
}

function crypt({ out, root, at, off, i, bar }: Beat) {
  if (i === 0) note(out, 'ghost', at, step * 12, root + 12, 0.27);
  if (i % 2 === 0) {
    strike(out, 'crypt', at + 0.025, 1.11, i === 0 ? 0.84 : 1);
    if (bar % 2) strike(out, 'crypt', at + step + 0.025, 0.75, 1.14);
  } else {
    leadNote(out, 'oud', off, 0.08, root + 19, 0.333);
    leadNote(out, 'oud', off + step, 0.072, root + 19, 0.264);
  }
}

function noon({ out, root, at, off, i, bar }: Beat) {
  if (i % 2 === 1) {
    strike(out, 'noon', off - 0.014, 0.81, i === 3 ? 0.91 : 1.04);
    if (i === 3 && bar % 2)
      note(out, 'mutedTrumpet', off, 0.126, root + 24, 0.31, -5);
  } else {
    // The two halves of a gallop, quick half a little behind the beat.
    hit(out, 'block', at, 0.354);
    hit(out, 'block', at + 0.117, 0.285);
  }
}

function nebula({ out, root, at, off, i, bar }: Beat) {
  const pitch = root + 24 + (i % 2 ? 7 : 0);
  leadNote(out, 'pulse', at + step, 0.078, pitch, 0.22, -1);
  note(out, 'clav', off + step, 0.061, pitch + 12, 0.185);
  if ((i + bar) % 4 === 0) strike(out, 'nebula', off, 0.874, 0.74 + 0.19 * i);
}

const play = { morgue, flume, aviary, crypt, noon, nebula };

/** A separate percussion part per fourth-circuit world. The solo parts
 * are printed once, so neither a tap nor a replay schedules new voices. */
export function roadAccent(world: WorldId, beat: Beat) {
  if (hasTake(world)) play[world](beat);
}
