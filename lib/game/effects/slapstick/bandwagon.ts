import type { landingStage } from '../../catalogue/encores/procession';
import type { CrashFrame } from '../../catalogue/wreck';
import { ease } from '../motion/easing';
import { INK, type CarnageBrush } from './carnage-brush';

// The boxes arrive on wheels. The Royal Box has misplaced one of its shoes.
const STEP = 200;
const GOLD = 0xffbd36;

function pedal(
  brush: CarnageBrush,
  x: number,
  t: number,
  spring: number,
  bare: boolean,
) {
  const phase = brush.reduced ? 0 : t * 12.4 + (bare ? Math.PI : 0);
  const swing = Math.sin(phase);
  const rise = brush.reduced ? 0 : Math.max(0, Math.cos(phase));
  const ankle = x + swing * 24;
  const y = (38 - rise * 17) * spring;
  const g = brush.tissue;
  g.moveTo(x, 0)
    .lineTo(ankle - 10, y)
    .stroke({ color: INK, width: 17, cap: 'round' });
  g.moveTo(x, 0)
    .lineTo(ankle - 10, y)
    .stroke({ color: 0xffecbd, width: 11, cap: 'round' });
  const foot = brush.art(
    bare ? 'stocking' : 'buckle',
    ankle,
    y,
    66 * spring,
    36,
    swing * rise * 0.53,
  );
  if (foot && !bare) foot.tint = 0xfff7d9;
}

function wheels(
  brush: CarnageBrush,
  x: number,
  distance: number,
  spring: number,
) {
  // Slow the spokes with the gear ratio to avoid wagon-wheel strobing.
  const roll = brush.reduced ? 0 : distance / 175;
  for (const side of [-1, 1])
    brush.art('wagonWheel', x + side * 63, 30 * spring, 46 * spring, 46, roll);
}

/** A hinged platform under each act. Travel and stride use only the recorded
 * position and the wreck clock, so reverse seeks can land mid-step. */
export function bandwagon(
  brush: CarnageBrush,
  w: CrashFrame,
  scene: ReturnType<typeof landingStage>,
  age: number,
) {
  if (scene?.travel === undefined) return;
  const { x, travel: distance } = scene;
  const spring = brush.reduced ? 1 : ease(age * 3);
  const g = brush.tissue;
  const pin = x + Math.sign(w.focusX - x) * 78;
  const tension = Math.min(1, Math.abs(w.focusX - x) / 242);
  if (scene.runout === undefined)
    brush.ribbon(pin, 0, w.focusX, w.focusY, age, 4, GOLD, 73 - tension * 68);
  g.ellipse(x, 53 * spring, 301 * spring, 7).fill({
    color: 0x501443,
    alpha: 0.24,
  });
  g.moveTo(x - 233 * spring, 8)
    .lineTo(x + 233 * spring, 8)
    .stroke({ color: INK, width: 9 });
  for (const side of [-1, 1]) {
    wheels(brush, x + side * STEP, distance, spring);
    pedal(brush, x + side * 53, age, spring, side === 1);
  }
  for (let i = -1; i <= 1; i++) {
    const lift = brush.reduced ? 0 : 2 * Math.sin(age * 9 - i);
    const panel = brush.art('valance', x + i * STEP, 10 + lift, 209, 35);
    if (panel) panel.scale.y *= spring;
  }
}
