import { GATE } from '../catalogue/crew';
import type { WorldId } from '../content';
import { CHARTS, pitch, stepTime, type Chart } from './charts';
import { echo, hit, master, MUSIC_HZ, note } from './instruments';

/** Eight bars, with every gate on beat one of its bar. */
export const SCORE_SECONDS = GATE.gap * 8;

/** Synchronous rhythm, tune and response loops plus the missed-jump ending. */
export interface Score<T> {
  band: T;
  hook: T;
  crowd: T;
  failure: T;
}

/** Allocate directly on native audio buffers in play, or on arrays for
 * offline audition. Both use the same integer sample boundaries. */
export function allocateScore<T>(make: (frames: number) => T): Score<T> {
  const loop = Math.round(MUSIC_HZ * SCORE_SECONDS);
  return {
    band: make(loop),
    hook: make(loop),
    crowd: make(loop),
    failure: make(Math.round(MUSIC_HZ * 2.12)),
  };
}

interface Bar {
  world: WorldId;
  chart: Chart;
  index: number;
  start: number;
  root: number;
  line: string;
}

const beat = GATE.gap / 4;

function degree(line: string, cell: number) {
  return '123456789ABC'.indexOf(line[cell] ?? '.') + 1;
}

// Keep roots in the upright bass register. All chord extensions come from
// the same scale and retain their intervals when the root changes octave.
function bassPitch({ chart, root }: Bar, relative: number) {
  const shift = pitch(chart, root) > 72 ? 36 : 24;
  return pitch(chart, root + relative - 1) - shift;
}

function strum(out: Float32Array, bar: Bar, at: number) {
  const lounge = bar.world === 'afterlife';
  const span = lounge ? 0.196 : 0.1;
  for (const degree of lounge ? [3, 5, 7] : [1, 3, 5]) {
    const key = bassPitch(bar, degree) + 12;
    note(out, bar.chart.chords, at + degree * 0.002, span, key, 0.19);
  }
}

function bassLine(out: Float32Array, bar: Bar, cell: number, at: number) {
  const { world, chart } = bar;
  const bass = degree(chart.bass, cell);
  if (!bass) return;
  const key = bassPitch(bar, bass);
  const short = cell === 7 || degree(chart.bass, cell + 1) > 0;
  const span = short
    ? 0.9 * (stepTime(chart, cell + 1) - stepTime(chart, cell))
    : 0.27;
  const instrument = world === 'carnival' ? 'brass' : 'bass';
  note(out, instrument, at, span, key, 0.63);
  if (world === 'office') note(out, 'clav', at, 0.1, key + 12, 0.22);
}

function rhythm(out: Float32Array, bar: Bar, cell: number) {
  const { chart, world } = bar;
  // The pirate station drops out for a beat. The crowd can fill the gap.
  if (world === 'radio' && bar.index === 3 && cell >= 6) return;
  const at = bar.start + stepTime(chart, cell);
  if (chart.kicks[cell] === 'x') hit(out, 'kick', at, cell ? 0.88 : 1.17);
  if (cell % 4 === 2)
    hit(out, 'snare', at, world === 'afterlife' ? 0.23 : 0.55);
  hit(out, 'tick', at, cell % 2 ? 0.28 : 0.1);
  if (chart.strums[cell] === 'x') strum(out, bar, at);
  bassLine(out, bar, cell, at);
}

function deskBell(out: Float32Array, bar: Bar, i: number, off: number) {
  hit(out, 'block', off + 0.017 * (i % 2), 0.21);
  if (i !== 3 || bar.index % 2 === 0) return;
  note(out, 'keys', off - 0.081, 0.21, 86, 0.27);
  note(out, 'keys', off, 0.16, 81, 0.21);
}

function localColor(out: Float32Array, bar: Bar, i: number) {
  const { world, chart, start } = bar;
  const at = start + i * beat;
  const off = at + chart.swing * beat;
  switch (world) {
    case 'farm':
      hit(out, 'block', off, 0.28);
      if (i === 3) hit(out, 'block', off + 0.06, 0.17);
      break;
    case 'candy':
      note(out, 'marimba', off, 0.1, bassPitch(bar, 5) + 24, 0.31, 4);
      break;
    case 'carnival':
      // Oom-pah-pah in triplets keeps the same four playable beats.
      strum(out, bar, at + beat / 3);
      strum(out, bar, at + (2 * beat) / 3);
      break;
    case 'office':
      deskBell(out, bar, i, off);
      break;
    case 'moon':
      hit(out, 'snare', at + 0.016, i % 2 ? 0.22 : 0.04);
      if (i === 3)
        note(out, 'orbit', off, 0.18, bassPitch(bar, 5) + 24, 0.19, 12);
      break;
    case 'afterlife':
      hit(out, 'tick', off + 0.032, 0.11);
      break;
    default:
      ornament(out, bar, i, at, off);
  }
}

function chime(
  out: Float32Array,
  at: number,
  off: number,
  root: number,
  i: number,
) {
  hit(out, 'block', at, 0.4);
  hit(out, 'tick', off, 0.5);
  note(out, 'celesta', off, 0.08, root + (i % 2 ? 24 : 28), 0.24);
}

function ornament(
  out: Float32Array,
  bar: Bar,
  i: number,
  at: number,
  off: number,
) {
  const root = bassPitch(bar, 1);
  switch (bar.world) {
    case 'reef':
      note(out, 'steelpan', off, 0.1, root + 24, 0.26, 7);
      if (i === 3) note(out, 'steelpan', off + 0.09, 0.08, root + 31, 0.21, 5);
      break;
    case 'feast':
      hit(out, 'block', at + 0.015, 0.27);
      note(out, 'celesta', off, 0.09, i % 2 ? 81 : 86, 0.2);
      break;
    case 'jurassic':
      if (i % 2 === 0) {
        note(out, 'brass', at, 0.18, root + 12, 0.33, -5);
        hit(out, 'kick', at + 0.063, 0.45);
      }
      break;
    case 'opera':
      note(out, 'organ', at, beat, bassPitch(bar, 1 + 2 * (i % 3)) + 12, 0.16);
      break;
    case 'gut':
      if (i % 2) note(out, 'bassoon', off, 0.127, root + 19, 0.38, -7);
      break;
    case 'clock':
      chime(out, at, off, root, i);
      break;
    default:
      venueAccent(out, bar, i, at, off, root);
  }
}

function elastic(out: Float32Array, off: number, root: number, i: number) {
  // A stretched string snaps back between the long pulls.
  if (i % 2)
    note(out, 'jawHarp', off, 0.13, root + 12, 0.38, i === 1 ? 12 : -7);
}

function march(out: Float32Array, at: number, root: number, i: number) {
  // Paired boots on one and three. A flam answers on the backbeat.
  if (i % 2) hit(out, 'snare', at + 0.031, 0.35);
  else note(out, 'brass', at + 0.047, 0.145, root, 0.45, -9);
}

function venueAccent(
  out: Float32Array,
  bar: Bar,
  i: number,
  at: number,
  off: number,
  root: number,
) {
  switch (bar.world) {
    case 'glue':
      elastic(out, off, root, i);
      break;
    case 'chapel':
      if (i % 2 === 0) note(out, 'organ', at, beat * 1.84, root + 12, 0.17);
      break;
    case 'vault':
      // Tumblers click in the holes left by the muted horn.
      hit(out, 'block', at, 0.22);
      if (i === 2) hit(out, 'tick', at + 0.072, 0.57);
      break;
    case 'radio':
      // Scratch the ident on the opening, the dropout and the turnaround.
      if (i === 2 && bar.index % 3 === 0) {
        note(out, 'talkbox', off, 0.084, root + 24, 0.32, 12);
        note(out, 'talkbox', off + 0.086, 0.08, root + 36, 0.31, -12);
      }
      break;
    case 'hatchery':
      march(out, at, root, i);
      break;
    case 'uranus':
      note(out, 'orbit', off, 0.16, bassPitch(bar, 1 + i * 2) + 24, 0.23);
      break;
  }
}

function melody(parts: Score<Float32Array>, bar: Bar, cell: number) {
  const { chart, line, start, index } = bar;
  const key = degree(line, cell);
  if (!key) return;
  let end = cell + 1;
  while (line[end] === '-') end++;
  const at = stepTime(chart, cell);
  const length = (stepTime(chart, end) - at) * 0.9;
  const slide = index === 7 && cell >= 4 ? -2 : 0;
  const accent = cell % 2 ? 0.71 : 0.93;
  note(
    parts.hook,
    chart.lead,
    start + at,
    length,
    pitch(chart, key),
    accent,
    slide,
  );
  if (cell % 2 === 0 || index % 2) {
    const third = pitch(chart, key + 2) - 12;
    note(parts.crowd, chart.reply, start + at + 0.011, length, third, 0.49);
  }
}

function flourishes(out: Float32Array, bar: Bar, i: number) {
  const at = bar.start + beat * i;
  const fifth = bassPitch(bar, i % 2 ? 5 : 3) + 24;
  note(out, bar.chart.reply, at + beat * 0.74, beat * 0.23, fifth, 0.38, 2);
  if (i % 2) hit(out, 'snare', at + 0.024, 0.51);
  if (i === 3 && bar.index % 2) {
    for (let j = 0; j < 4; j++) {
      hit(out, 'snare', at + (j * beat) / 4, 0.18 + j * 0.12);
    }
  }
}

function missedJump(out: Float32Array, chart: Chart) {
  const top = chart.tonic - 5;
  for (let n = 0; n < 4; n++) {
    const at = n * 0.316;
    const length = n === 3 ? 0.827 : 0.26;
    const dive = n === 3 ? -11 : -1;
    note(out, 'brass', at, length, top - n, 0.76, dive);
    note(out, 'bass', at, length, top - n - 12, 0.67, dive);
    hit(out, 'block', at, 0.21);
  }
  note(out, 'marimba', 1.88, 0.224, top + 19, 0.68, -3);
  master(out, 0.105, 0.39);
}

function* writeBar(bar: Bar, parts: Score<Float32Array>) {
  for (let cell = 0; cell < 8; cell++) rhythm(parts.band, bar, cell);
  for (let i = 0; i < 4; i++) localColor(parts.band, bar, i);
  yield;
  for (let cell = 0; cell < 8; cell++) melody(parts, bar, cell);
  for (let i = 0; i < 4; i++) flourishes(parts.crowd, bar, i);
  yield;
}

/** Each yield marks a bounded unit of synthesis. No animation tick,
 * native oscillator or clock is needed to reproduce these samples. */
export function* writeScore(world: WorldId, parts: Score<Float32Array>) {
  const chart = CHARTS[world];
  for (const [index, [root, line]] of chart.bars.entries()) {
    yield* writeBar(
      { world, chart, root, line, index, start: index * GATE.gap },
      parts,
    );
  }
  missedJump(parts.failure, chart);
  yield;
  echo(parts.hook, chart.echo[0] * beat, chart.echo[1]);
  yield;
  master(parts.band, 0.074, 0.39);
  yield;
  master(parts.hook, 0.061, 0.33);
  yield;
  master(parts.crowd, 0.044, 0.25);
}
