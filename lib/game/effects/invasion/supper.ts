import type { Playbill } from '../../acts/casting';
import { STOMP_READY } from '../../catalogue/crash-show';
import { RINGS, ringAt, type Bank } from '../../catalogue/encores/banking';
import { ESCALATION_AT } from '../../catalogue/escalation';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';

// Every performance reaches the big sneeze, including the one where
// the audience never presses a button. Leave the boot a clear stage.
const courses = RINGS.count - RINGS.interval - 1;
const last = ringAt(RINGS.count - 1);
const sneeze = last - RINGS.approach;
const exit = STOMP_READY - 0.014;

function pulse(at: number, rise: number, hold: number, end: number) {
  return smoothStep(0, rise, at) * smoothStep(end, hold, at);
}

// Tapping early brings a bite forward. A late flurry can never serve the
// same guest twice. Only the latest receipt exists in a recorded frame.
function menu(bank: Bank, time: number) {
  const played = Math.max(0, bank.turn - RINGS.interval);
  let eaten = Math.min(courses, played);
  if (bank.untimed) {
    while (eaten < courses && time >= ringAt(RINGS.interval + eaten)) eaten++;
  }
  const due = ringAt(RINGS.interval + eaten - 1);
  const caught = played === eaten && bank.last ? bank.last.at : due;
  const at = bank.untimed ? Math.min(due, caught) : caught;
  return { eaten, at, finish: played > courses };
}

// A catch-up bounce gets the same immediate hiccup as a charge played on
// arrival. Timed films can also have a softer catch or a crossed-eye miss.
function hiccup(bank: Bank, time: number, reduced: boolean) {
  const note = bank.last;
  if (!note || note.at < ESCALATION_AT) return { kick: 0, score: 0, since: 1 };
  const { grade } = note;
  const score = grade === 'perfect' ? 1 : grade === 'good' ? 0.67 : -0.86;
  const since = reduced ? 1 : time - note.at;
  const kick = score * (reduced ? 0.31 : pulse(since, 0.05, 0.1, 0.32));
  return { kick, score, since };
}

// Hold one drawing for each course in reduced motion.
function heldPose(eaten: number, time: number) {
  if (eaten === courses && time < sneeze) return sneeze - 0.25;
  return ringAt(RINGS.interval + eaten) - 0.04;
}

function beat(bank: Bank, time: number, reduced: boolean) {
  const { eaten, at, finish } = menu(bank, time);
  const { kick, score, since } = hiccup(bank, time, reduced);
  const age = reduced || !eaten ? 1 : time - at;
  const gulp = age >= 0 && age < 0.31;
  const target = gulp ? eaten - 1 : eaten;
  const spray = since < 0.315 ? since : age;
  const pull = gulp ? smoothStep(0, score < 0 ? 0.288 : 0.213, age) : 0;
  const fill = (eaten - (gulp ? 1 - pull : 0)) / courses;
  const clock = reduced ? heldPose(eaten, time) : time;
  return {
    clock,
    age,
    spray,
    eaten,
    target,
    gulp,
    kick,
    pull,
    fill,
    finish,
    score,
  };
}

function jaws(cue: ReturnType<typeof beat>, motion: number) {
  const { clock, age, target, gulp, kick } = cue;
  const due = ringAt(target + RINGS.interval);
  const innards = clock - sneeze;
  const release = smoothStep(0.02, 0.39, innards);
  const shorts = smoothStep(-0.024, 0.34, innards);
  const belch = pulse(innards + 0.072, 0.104, 0.195, 0.43);
  const strain = pulse(innards + 0.32, 0.235, 0.256, 0.39);
  const hunger = target < courses ? smoothStep(-0.71, -0.16, clock - due) : 0;
  const bite = gulp ? smoothStep(0.276, 0.128, age) : 1;
  const chew = 0.05 + 0.77 * hunger + 0.17 * Math.abs(kick);
  const gulping = gulp
    ? Math.max(0.57 * smoothStep(0, 0.072, age), chew)
    : chew;
  const open = Math.max(0.04, gulping * bite, belch, 0.13 * release);
  const jolt = motion * (0.15 * kick - 0.094 * belch + 0.055 * strain);
  const squash = jolt + 0.024 * motion * Math.sin(7.6 * clock);
  return { hunger, open, release, shorts, belch, strain, squash };
}

/**
 * The old six-sweep bet and the original seven-rebound films have no encore
 * marker. Read the landing clock even if the clip is paused, played
 * backwards or starts halfway through the show.
 */
export function invasionAt(
  bill: Playbill | undefined,
  wreck: Pick<CrashFrame, 'show' | 'time'> | null,
  reduced: boolean,
) {
  const show = wreck?.show;
  const bank = show?.bank;
  if (!wreck || bill?.finale !== 'invasion' || !bank?.encore || show?.stomp)
    return;
  const time = wreck.time;
  if (time < ESCALATION_AT || time >= exit) return;
  const motion = reduced ? 0 : 1;
  const cue = beat(bank, time, reduced);
  const face = jaws(cue, motion);
  const entry = reduced ? 1 : smoothStep(0, 0.356, time - ESCALATION_AT);
  const end = reduced ? 1 : smoothStep(exit, exit - 0.102, time);
  const swing = Math.sin(cue.clock * 5.37);
  const tilt = 0.04 * swing + 0.081 * cue.kick - 0.107 * face.belch;
  const gain = 0.84 + 0.126 * cue.fill + 0.041 * face.strain;
  return {
    ...cue,
    ...face,
    motion,
    alpha: Math.min(entry * 2, 1) * end,
    rotation: motion * (tilt - 0.37 * (1 - entry)),
    scale: gain * (0.37 + 0.63 * entry) * (0.57 + 0.43 * end),
  };
}

/** All body and face cues for one instant of the performance. */
export type Supper = NonNullable<ReturnType<typeof invasionAt>>;

function incoming(p: Supper, i: number) {
  const biting = p.gulp && i === p.target;
  const delta = p.clock - ringAt(i + RINGS.interval) - (biting ? p.age : 0);
  const alive = i >= p.target;
  const enter = alive ? smoothStep(-0.935, -0.505, delta) : 0;
  const close = smoothStep(-0.55, 0, delta);
  const pull = biting ? p.pull : 0;
  const linger = 1 - pull;
  const side = i === 1 ? 1 : -1;
  const roll = Math.sin(p.clock * 7 + i * 2) * p.motion;
  const arc = Math.sin(pull * Math.PI);
  const x = side * (0.59 - 0.079 * enter - 0.056 * close);
  const y = -0.345 + 0.368 * enter + 0.151 * close + 0.043 * roll;
  const jump = (p.score < 0 ? -0.159 : 0.093) * arc;
  const spin = p.score < 0 ? -0.86 : 1;
  const angle = 0.21 * roll - side * (0.45 * (1 - enter) + arc * spin);
  return {
    x: x * linger - 0.08 * pull,
    y: y * linger + 0.199 * pull - jump,
    angle,
    size: enter * (0.297 + i * 0.042) * (1 - smoothStep(0.37, 1, pull)),
    stretch: 0.32 * arc,
  };
}

function returnFlight(p: Supper, i: number) {
  const u = p.release;
  const slot = i === 2 ? 0 : i === 0 ? -1 : 1;
  const bounce = Math.sin(u * Math.PI);
  const spin = p.motion * Math.sin(p.clock * 7.7 + i * 1.4);
  const crown = 1 - Math.abs(slot);
  const x = slot * (0.493 - 0.029 * spin + 0.024 * p.kick);
  const y = -0.237 - 0.195 * crown - 0.068 * p.kick + 0.037 * spin;
  return {
    x: x * u - 0.08 * (1 - u),
    y: y * u + 0.198 * (1 - u) - 0.186 * bounce,
    angle: 0.32 * slot + 0.21 * spin + 3.14 * bounce * (slot || 1),
    size: (0.234 + 0.048 * crown) * smoothStep(0, 0.44, u),
    stretch: -0.34 * bounce,
  };
}

/** A caught snack goes right back into orbit when the ring gives way. */
export function snackAt(p: Supper, index: number) {
  return p.release > 0 ? returnFlight(p, index) : incoming(p, index);
}
