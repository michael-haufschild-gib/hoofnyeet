import { gout } from '../../../acts/crossing';
import { highNote, dessert } from '../../../catalogue/encores/chorus';
import { noise } from '../../../catalogue/escalation';
import type { CrashFrame } from '../../../catalogue/wreck';
import type { ArcadeShot } from '../../../crew/sightlines';
import type { GameState } from '../../../game-state';
import { smoothStep } from '../../../weather/clock';
import type { Players } from '../../gear/players';
import { WING } from '../../opera/chorus';
import { plateAt } from '../../opera/supper';
import { survivor } from '../../sky/cast';
import { onGlass } from '../bloodbath';
import { witness, wings } from '../turn';
import type { Ambush } from './bite';

type Seat = ReturnType<typeof plateAt>;

function swallow(
  p: Players,
  shot: ArcadeShot,
  s: GameState,
  chair: Seat,
  t: number,
  jaw: Ambush,
) {
  if (t < 0.15 || t > dessert.burst + 0.31) return;
  const wind = smoothStep(0.15, 0.74, t);
  const bite = t - dessert.catch;
  const belch = t - dessert.burst;
  const reach = smoothStep(-0.28, 0, bite);
  const bulge = smoothStep(0, 0.83, bite);
  const burst = smoothStep(0, 0.26, belch);
  const hiccup = Math.sin(t * 19.6);
  const swell = bulge * (1 + hiccup * 0.057);
  const size = chair.size * (0.74 + wind * 0.39 + swell * 0.65 + burst * 0.62);
  const at = 0.23 * (1 - reach) + 0.16 * (1 - bulge);
  const x =
    chair.x + WING * chair.size * (at + 1.19 * (1 - wind) + burst * 1.24);
  const y =
    chair.y -
    chair.size *
      (0.11 * Math.sin(wind * Math.PI) + 0.18 * swell + 0.46 * burst);
  const angle =
    WING * (0.31 * (1 - wind) - 0.03 * hiccup + 0.27 * bulge + burst * 1.36);
  const alpha = onGlass(shot, x, y, size, wind * (1 - burst));
  jaw.poseAt(
    p,
    s,
    Math.min(1.82, Math.max(0, gout.rise + bite)),
    { x, y, angle, size, alpha },
    -WING,
  );
}

// The involuntary belch sends the guest across the stage again, tearing
// the original mouthful loose in a parabolic trail.
function burp(
  p: Players,
  shot: ArcadeShot,
  s: GameState,
  chair: Seat,
  t: number,
) {
  const age = t - dessert.burst;
  if (age < 0 || age > 2.93) return;
  const rise = smoothStep(0, 0.12, age);
  const u = Math.min(1, age / 1.12);
  const v = Math.max(0, age - 1.12);
  const x =
    chair.x +
    (shot.w - 2 * chair.x) * u +
    WING * chair.size * v * (0.64 + 0.45 * Math.sin(9 * v));
  const y =
    chair.y +
    chair.size *
      (0.53 * u * u - 0.48 * Math.sin(u * Math.PI) - 0.81 * Math.sin(v * 4.1));
  const alpha = 1 - smoothStep(2.27, 2.92, age);
  const size = chair.size * rise * (0.6 + 0.31 * Math.sin(u * Math.PI));
  const visible = onGlass(shot, x, y, size, alpha);
  wings(p, survivor(s.seed, false), x, y, size, age, visible);
  p.print(
    'crown',
    x,
    y - size * 0.41,
    size * 0.56,
    0.23 * WING + 0.38 * Math.sin(t * 12),
    visible,
  );
  const n = Math.ceil(7 + 12 * p.density);
  for (let i = 0; i < n; i++) {
    const d = noise(s.seed, 930 + i);
    const h = age * (0.68 + d * 0.77);
    const dx = h * WING * (d - 0.74) * 3.76;
    const dy = h * (h * 2.24 - 2.73 * noise(s.seed, 1003 + i));
    const key = i % 5 === 0 ? 'gutLoop' : i % 3 === 0 ? 'tooth' : 'droplet';
    p.print(
      key,
      chair.x + dx * chair.size,
      chair.y + dy * chair.size,
      chair.size * (0.093 + 0.26 * d) * rise,
      age * (5 + i),
      1 - smoothStep(0.56, 1.27, age),
    );
  }
}

function applause(enjoy: number, scare: number) {
  if (enjoy > 0.5) return 2;
  return scare > 0.1 ? 1 : 0;
}

function patrons(
  p: Players,
  shot: ArcadeShot,
  seed: number,
  t: number,
  leave: number,
) {
  if (t < 1.54) return;
  const size = Math.min(shot.h * 0.316, shot.w * 0.26, 286);
  for (const i of [1, 3]) {
    const dir = i === 1 ? WING : -WING;
    const u = t - 1.56 - (i === 1 ? 0 : 0.56);
    const enter = smoothStep(0, 0.41, u);
    const scare = smoothStep(0.35, 0.52, u);
    const enjoy = smoothStep(0.72, 0.84, u);
    const beat = 0.5 + 0.5 * Math.sin(u * 12 + dir);
    const width = size * (0.91 + 0.16 * beat + 0.21 * scare);
    const wing = (0.43 - 0.87 * (1 - enter) - leave) * width;
    const x = dir === 1 ? wing : shot.w - wing;
    const y =
      shot.bottom - size * (0.54 + 0.3 * beat) + size * (1 - enter + leave);
    const key = witness(seed, i) + '-' + applause(enjoy, scare);
    const alpha = onGlass(shot, x, y, width, enter);
    p.print(
      key,
      x,
      y,
      width,
      dir * (0.32 * beat - 0.19 - scare * 0.24),
      alpha,
      dir,
      0.97 + 0.12 * beat,
    );
  }
}

/** A short run can end mid-note. Longer ones give the pilot time to get
 * eaten a second time and the first two witnesses a reason to come back. */
export function secondHelpings(
  p: Players,
  shot: ArcadeShot,
  s: GameState,
  w: CrashFrame,
  jaw: Ambush,
) {
  const curtain = w.show?.curtain;
  if (p.gentle || curtain === undefined || !p.art['rattle-0']) return;
  const t = w.time - highNote(curtain, 2);
  if (t < 0 || t > 5.2) return;
  const chair = plateAt(shot);
  const boot = w.show?.stomp;
  const leave = boot ? smoothStep(0, 0.16, w.time - boot.at) : 0;
  swallow(p, shot, s, chair, t, jaw);
  patrons(p, shot, s.seed, t, leave);
  burp(p, shot, s, chair, t);
}
