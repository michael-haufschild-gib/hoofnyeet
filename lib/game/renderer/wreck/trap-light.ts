import type { Graphics } from 'pixi.js';
import { touchesView, type WorldView } from '../../art/visibility';
import type { CrashFrame } from '../../catalogue/wreck';
import {
  fieldPressure,
  FIELD_RADIUS,
  PORTAL_RELEASE,
} from '../../data/trap-field';
import { smoothStep } from '../../weather/clock';

type Stage = WorldView & { shadow: Graphics; reduced: boolean };
type Halo = {
  g: Graphics;
  u: number;
  x: number;
  y: number;
  age: number;
  alpha: number;
};

const dark = 0x38204d;
const mint = 0x54ffef;
const rose = 0xff68de;

// Draw the helix in three rising brush strokes. The far edge is thin;
// the passing lip rolls up under the parts being sucked into the air.
function intake(a: Halo) {
  const { g, u, x, y, age, alpha } = a;
  for (let i = 0; i < 3; i++) {
    const f = (age * 1.66 + (i + 0.42) / 3) % 1;
    const cy = y + (97 - f * 236) / u;
    const rx = (160 - 64 * f) / u;
    const left = x - rx,
      right = x + rx;
    const h = 44 / u;
    const power = alpha * Math.sin(f * Math.PI);
    const swipe = () =>
      g
        .moveTo(left + rx * 0.44, cy + h * 0.82)
        .bezierCurveTo(
          x + rx,
          cy + h * 1.64,
          right + rx * 0.56,
          cy - h * 0.73,
          x + rx * 0.27,
          cy - h * 0.39,
        )
        .bezierCurveTo(
          left - rx * 0.04,
          cy - h * 0.05,
          left - rx * 0.29,
          cy - h * 1.03,
          left + rx * 0.24,
          cy - h * 1.56,
        );
    swipe().stroke({ color: dark, width: 10 / u, alpha: power * 0.65 });
    swipe().stroke({ color: mint, width: 5 / u, alpha: power });
    g.circle(left + rx * 0.24, cy - h * 1.56, 6 / u).fill({
      color: 0xfff9c9,
      alpha: power,
    });
  }
}

function rim(a: Halo, r: number, turn: number, clockwise: boolean) {
  const { g, u, x, y, alpha } = a;
  const color = clockwise ? 0xffdda7 : rose;
  for (let i = 0; i < 2; i++) {
    const from = turn + Math.PI * i;
    const to = from + 2.28;
    const ax = x + r * Math.cos(from),
      ay = y + r * Math.sin(from);
    g.moveTo(ax, ay)
      .arc(x, y, r, from, to)
      .stroke({ color: dark, width: 13 / u, alpha: alpha * 0.67 });
    g.moveTo(ax, ay)
      .arc(x, y, r, from, to)
      .stroke({ color, width: 6 / u, alpha });
    const end = clockwise ? to : from;
    g.circle(x + r * Math.cos(end), y + r * Math.sin(end), 6 / u).fill({
      color: 0xffffef,
      alpha,
    });
  }
}

// A pair of counter-rotating lips, then a spray in the exit direction.
function portal(a: Halo) {
  const { age, u } = a;
  const burst = smoothStep(PORTAL_RELEASE - 0.04, PORTAL_RELEASE + 0.2, age);
  rim(a, (100 + burst * 56) / u, age * 5.8, true);
  rim(a, (128 + burst * 56) / u, 1 - age * 5.8, false);
  if (age > PORTAL_RELEASE) exit(a, burst);
}

function exit(a: Halo, burst: number) {
  const { g, u, x, y, alpha } = a;
  for (let i = 0; i < 5; i++) {
    const spread = (i - 2) * (46 + 16 * burst);
    const dx = (120 * burst + i * 11) / u;
    const dy = (spread - 36 * burst) / u;
    const length = (42 + i * 6) / u;
    g.moveTo(x + dx, y + dy)
      .lineTo(x + dx + length, y + dy - 0.47 * length)
      .stroke({ color: 0xfff2b9, width: 6 / u, alpha });
  }
}

/** Follow the moving machine behind the cast. Draw at its projected
 * position so the monocle, slow motion and rewinds cover the same target. */
export function lightTrap(stage: Stage, w: CrashFrame) {
  const field = w.field;
  if (!field) return;
  const source = w.bodies.find((p) => p.id === field.id);
  if (
    !source ||
    !touchesView(stage, source.x, source.y, FIELD_RADIUS, FIELD_RADIUS)
  )
    return;
  const age = w.time - field.at;
  const alpha = source.alpha * fieldPressure(field.kind, age);
  if (alpha < 0.02) return;
  const scale = stage.shadow.scale.x;
  const gain = Math.max(1, Math.max(source.w, source.h) / 160);
  const halo = {
    g: stage.shadow,
    u: scale / gain,
    x: source.x / scale,
    y: source.y / scale,
    age: stage.reduced ? 0 : age,
    alpha,
  };
  if (field.kind === 'portal') portal(halo);
  else intake(halo);
}
