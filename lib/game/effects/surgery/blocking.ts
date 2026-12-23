import type { ArcadeShot } from '../../crew/sightlines';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import { nextRebound, type StitchUp } from '../../catalogue/crash-show';
import { shortCut } from '../../catalogue/encores/pace';
import { polkaCue } from '../../catalogue/encores/polka';
import { stitchCue, surgeryTime } from '../../catalogue/encores/surgery';
import { elapsed, smoothStep } from '../../weather/clock';

interface Point {
  x: number;
  y: number;
}

/** Work in the same magnified poses as the actor layer, even under the lens. */
export function projectTie(
  shot: ArcadeShot,
  w: CrashFrame,
  b: BodyPose,
  tie: Point,
) {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle);
  return {
    x: shot.x + (b.x - w.focusX + (c * tie.x - s * tie.y) * b.w) * shot.zoom,
    y: shot.y + (b.y - w.focusY + (s * tie.x + c * tie.y) * b.w) * shot.zoom,
  };
}

function suite(shot: ArcadeShot, reserved: number) {
  const { top, bottom, w } = shot;
  const span = Math.max(1, bottom - top);
  const down = Math.min(span * 0.45, Math.max(0, reserved - top));
  const room = span - down;
  const size = Math.min(350, w * 0.295, room * 0.68);
  return { x: w * 0.258, y: top + down + size * 0.562 + room * 0.049, size };
}

function beats(s: StitchUp, w: CrashFrame, still: boolean) {
  const t = w.time;
  const quick = !!w.show?.bank;
  const compressed = shortCut(w.show);
  const clock = surgeryTime(quick, compressed);
  if (t < clock.enter) return;
  const last = s.links[s.links.length - 1];
  const age = elapsed(t, last?.at);
  const yank = elapsed(t, s.yank?.at);
  const cut = elapsed(t, s.cutAt);
  const turn = smoothStep(0, 0.083, age) * (1 - smoothStep(0.12, 0.44, age));
  const beat = w.show && nextRebound(w.show, t);
  const cue =
    beat && !w.kicks && stitchCue(s, beat.index, t, quick, compressed);
  const reach = cue && beat ? smoothStep(1.12, 0.36, beat.until) : 0;
  const glow = !!cue && beat?.open && beat.ready && !polkaCue(w);
  const fumble = !s.yank ? smoothStep(0.018, 0.39, cut) : 0;
  const transfer = smoothStep(0.018, 0.316, yank);
  const motion = still ? 0 : 1;
  const open = smoothStep(clock.enter, clock.enter + 0.49, t);
  const finish = 1 - smoothStep(0.8, clock.tail, cut);
  return {
    time: t,
    motion,
    open,
    finish,
    turn,
    reach,
    glow,
    yank,
    cut,
    transfer,
    blunder: fumble,
  };
}

/** The box is on wheels. It rolls in from the left and flees the same way. */
function castors(beat: NonNullable<ReturnType<typeof beats>>, yanked: boolean) {
  const gone = yanked ? smoothStep(0.3, 1.15, beat.yank) : 1 - beat.finish;
  const away = beat.motion * Math.max(1 - beat.open, gone);
  const rush = 4 * away * (1 - away);
  return {
    away,
    rattle: 0.035 * rush * Math.abs(Math.sin(beat.time * 21)),
    lean: 0.17 * rush * (gone ? -1 : 1),
  };
}

function blend(start: number, end: number, mix: number) {
  if (mix === 1) return end;
  return start + (end - start) * mix;
}

/** First a grand consultant at the table, then a real Rapier passenger.
 * The change in scale is a cutout travelling down its own thread. */
export function operatingPose(
  shot: ArcadeShot,
  w: CrashFrame,
  still: boolean,
  reserved = 0,
) {
  const s = w.show?.surgery;
  if (!s) return;
  const beat = beats(s, w, still);
  if (!beat || beat.finish === 0) return;
  const seat = suite(shot, reserved);
  const doctor = s.yank && w.bodies.find((b) => b.id === s.yank?.bodyId);
  const end = doctor ? projectTie(shot, w, doctor, { x: 0, y: 0 }) : seat;
  const { open, finish, turn, reach, transfer, motion, blunder, time } = beat;
  const { away, rattle, lean } = castors(beat, !!s.yank);
  seat.x -= away * (seat.x + seat.size * 0.8);
  const shiver = Math.sin(time * 8.5) * 0.024;
  const tilt =
    (turn * 0.18 + shiver - reach * 0.079 + 0.18 * blunder + lean) * motion;
  const drop = (shiver + 0.06 * turn + 0.096 * blunder) * motion - rattle;
  const arc = motion * Math.sin(transfer * Math.PI) * seat.size * 0.24;
  const size = seat.size * (1 + motion * (0.055 * turn - 0.16 * blunder));
  const scale = doctor ? doctor.w * shot.zoom : size;
  return {
    ...beat,
    seat,
    s,
    rattle,
    fade: motion || (s.yank ? open : open * finish),
    x: blend(seat.x, end.x, transfer),
    y: blend(seat.y + seat.size * drop, end.y, transfer) - arc,
    size: blend(size, scale, transfer),
    angle: blend(tilt, doctor?.angle ?? tilt, transfer),
  };
}

/** A single frame drives the cuffs, needle, eyes, cart, wraps and sutures. */
export type Operation = NonNullable<ReturnType<typeof operatingPose>>;

/** Convert points on the 256-unit surgeon cutout into screen coordinates. */
export function onCoat(p: Operation, x: number, y: number) {
  const scale = p.size / 256;
  const cos = Math.cos(p.angle) * scale,
    sin = Math.sin(p.angle) * scale;
  return { x: p.x + cos * x - sin * y, y: p.y + sin * x + cos * y };
}

/** A shoulder, hinged elbow and two alternative jaw shapes share one pivot. */
export function wrist(p: Operation, side: 1 | -1) {
  const right = side === 1;
  const flail = p.transfer * p.motion * Math.sin(p.time * 17 + side);
  const work = right ? p.turn - 0.34 * p.reach : 0.25 * p.turn;
  const motion = p.motion;
  const alarm = !!p.s.yank;
  const cross = p.blunder;
  const x = (91 + motion * (22 * work + flail * 19)) * (1 - cross * 0.79);
  const y =
    35 + motion * (49 * work - 25 * p.transfer + flail * 45) + cross * 24;
  const angle = motion * (0.09 + work * 0.94 + flail * 0.89) - 1.79 * cross;
  const gape = alarm || (!cross && p.turn < 0.45 && !!p.glow);
  return { x: side * x, y, angle: side * angle, gape };
}
