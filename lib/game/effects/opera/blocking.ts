import { phraseAge, RISE } from '../../catalogue/encores/chorus';
import { sceneTime } from '../../catalogue/encores/pace';
import { curtain } from '../../art/optics';
import type { Duet } from '../../catalogue/crash-show';
import {
  score,
  ariaRate,
  ariaWindow,
  looseDentures,
} from '../../catalogue/encores/aria';
import type { ArcadeShot } from '../../crew/staging';
import { elapsed, smoothStep } from '../../weather/clock';
import { clamp } from '../motion/easing';
import type { Soloist } from '../../acts/soloists';
import { belt, mouthOf } from './guest-voice';

// The print is 720 ms long. Align the vibrating vowel to both recordings
// even when a seek drops us halfway through the second syllable.
function sing(
  t: number,
  reduced: boolean,
  notes: ReturnType<typeof score>,
  entry?: number,
) {
  let voice = 0;
  for (const note of notes) {
    const age = phraseAge(t, entry, note) * ariaRate(note.take);
    const tremolo = reduced ? 1 : 0.95 + 0.05 * Math.sin(age * 44);
    const vowel =
      smoothStep(0.058, 0.31, age) * (1 - smoothStep(0.55, 0.72, age));
    voice += vowel * tremolo;
  }
  return voice;
}

function recoil(age: number) {
  return smoothStep(0, 0.09, age) * (1 - smoothStep(0.16, 0.51, age));
}

function response(duet: Duet, time: number) {
  const reply = duet.second ?? duet.first;
  const bite = elapsed(time, duet.bite?.at);
  const age = elapsed(time, reply?.at);
  const gasp = recoil(age);
  const hiccup = recoil(bite - 0.76);
  return {
    age,
    wince: reply?.hit ? 0 : gasp,
    gasp: reply?.hit ? gasp : 0,
    gargle:
      smoothStep(0, 0.08, bite) * (1 - smoothStep(0.43, 0.76, bite)) +
      hiccup * 0.7,
    bite,
    ready: looseDentures(duet),
  };
}

// A narrow stage puts the soloist over the orchestra. A wide one keeps
// the right-hand lane open for the player, their locator and the piano.
function place(shot: ArcadeShot, stretch: number, lift: number) {
  const { w, top, bottom } = shot;
  const room = Math.max(1, bottom - top);
  const tall = smoothStep(0.72, 1.13, room / w);
  const size = Math.min(w * (0.39 + 0.195 * tall), room * (0.72 - 0.19 * tall));
  const side = 0.254 + 0.096 * tall;
  const rest = top + size * 0.59 + room * 0.038;
  const y = rest + (1 - lift) * room * 0.57;
  return { x: w * side, y, size: size * stretch, tall };
}

/** The open vowel of the lady with the pearls. */
const LIPS = { x: 0.008, y: 0.14 };

/** All motion is derived from simulation seconds. No spring state,
 * previous direction or wall-clock time survives a seek. */
export function operaPose(
  shot: ArcadeShot,
  duet: Duet | undefined,
  time: number,
  reduced: boolean,
  quick = false,
  compressed = false,
  entry?: number,
  guest?: Soloist,
) {
  const script =
    entry === undefined ? sceneTime(time, compressed) : time + (RISE - entry);
  if (!duet || script < 8.56 || script >= 14.76) return;
  const motion = Number(!reduced);
  const reaction = response(duet, time);
  const { wince, gasp, gargle } = reaction;
  const voice =
    guest && entry !== undefined
      ? belt(guest, entry, time)
      : sing(time, reduced, score(quick, compressed), entry);
  const rise = curtain(script);
  const wobble = Math.sin((time - 9.31) * 9.3);
  const stretch =
    1 +
    motion * (0.063 * voice - 0.043 * wince + gasp * 0.056 + 0.014 * wobble);
  const lift = reduced ? 1 : rise;
  const placeOnStage = place(shot, stretch * (0.18 + 0.82 * lift), lift);
  const pitch = 0.05 * wobble + wince * 0.19 - gasp * 0.11;
  const swoon = gargle * (0.38 + 0.075 * Math.sin(time * 26));
  return {
    ...placeOnStage,
    ...reaction,
    mouth: guest ? mouthOf(guest) : LIPS,
    time,
    script,
    entry,
    quick,
    duet,
    motion,
    voice,
    reduced,
    cue: quick ? undefined : ariaWindow(duet, time),
    alpha: reduced ? rise : clamp(3 * rise),
    angle: reduced ? 0 : pitch + swoon - 0.19 * (1 - lift),
  };
}

/** The same blocking drives the bellows, soloist, gloves and both jaws. */
export type OperaPose = NonNullable<ReturnType<typeof operaPose>>;

/** The same mouth socket catches the winged passenger and drops the dentures. */
export function lip({ x, y, size, angle, mouth }: OperaPose) {
  return {
    x: x + size * (mouth.x - mouth.y * Math.sin(angle)),
    y: y + size * mouth.y * Math.cos(angle),
  };
}

// The upper plate goes first and hangs in the air, gnashing at nothing.
// When the lower catches up, chase the moving wreck. Zip back on a miss.
function chase(shot: ArcadeShot, p: OperaPose) {
  const { time, duet, x, y, size, tall } = p;
  const start = duet.second?.at;
  const toward = p.ready ? smoothStep(0, 0.65, elapsed(time, start)) : 0;
  const off = 1 - smoothStep(13.28, 13.83, p.script);
  const across = p.reduced ? 0 : toward * off;
  const out = x > shot.w / 2 ? -1 : 1;
  const baseX = x + out * size * (0.51 - 0.16 * tall);
  const baseY = y + size * (0.34 + 0.12 * tall);
  const aimX = shot.x - 98 * shot.zoom;
  const aimY = Math.max(shot.top + 26, shot.y - 135 * shot.zoom);
  const width = size * 0.38;
  const right = Math.min(shot.w * 0.28, Math.max(42, 115 * shot.zoom));
  return {
    x: baseX + (aimX - baseX) * across,
    y: baseY + (aimY - baseY) * across,
    width: width + (right - width) * across,
  };
}

/** A prop switches from paper to a collider on the very tick of the bite. */
export function platePose(shot: ArcadeShot, p: OperaPose, index: 0 | 1) {
  const { time, duet, motion, size } = p;
  const note = index === 0 ? duet.first : duet.second;
  if (!note?.hit || p.bite >= 0 || p.script >= 13.83) return;
  const age = elapsed(time, note.at);
  if (age < 0) return;
  const a = lip(p),
    b = chase(shot, p);
  const hop =
    smoothStep(0, 0.45, age) * (1 - smoothStep(13.3, 13.83, p.script));
  const travel = p.reduced ? 1 : hop;
  const clack = motion * (0.5 + 0.5 * Math.sin(time * 39));
  const gap = (index === 0 ? -1 : 1) * b.width * (0.127 + 0.072 * clack);
  return {
    x: a.x + (b.x - a.x) * travel,
    y:
      a.y +
      (b.y - a.y + gap) * travel -
      motion * size * 0.22 * Math.sin(travel * Math.PI),
    width: size * 0.09 + (b.width - size * 0.09) * travel,
    angle:
      motion *
      ((index === 0 ? -1 : 1) * (1 - hop) * 2.7 + 0.07 * Math.sin(time * 12)),
  };
}
