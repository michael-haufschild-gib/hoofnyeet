import { Mesh, MeshGeometry, Texture } from 'pixi.js';
import { noise } from '../../catalogue/escalation';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/sightlines';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import type { Socket } from './sling';

const segments = 16;
function sheet() {
  const uv = new Float32Array((segments + 1) * 4);
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const k = i * 2;
    uv.set([i / segments, 0, i / segments, 1], 4 * i);
    if (i < segments) indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const g = new MeshGeometry({
    uvs: uv,
    positions: new Float32Array(uv.length),
    indices: new Uint32Array(0),
  });
  g.indexBuffer.data = new Uint16Array(indices);
  return g;
}

interface Pressure {
  x: number;
  y: number;
  floor: number;
  angle: number;
  spin: number;
  phase: number;
  wind: number;
  drag: number;
  length: number;
  girth: number;
}

// Evaluate the tissue angle at ejection time along the jet. The base
// rotates with the hip, the leading edge still has the old heading and
// the detached beads fall under gravity. The road flattens the underside.
function trail(vertices: Float32Array, p: Pressure) {
  let x = p.x,
    y = p.y;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const r = p.angle - p.spin * u + 0.15 * Math.sin(p.phase * 17 - u * 9.7);
    const dx = Math.cos(r) - p.wind * u;
    const dy = Math.sin(r) + u * (p.drag + 0.81);
    if (i) {
      x += (dx * p.length) / segments;
      y += (dy * p.length) / segments;
    }
    const radius =
      (p.girth * (1 + 0.17 * Math.sin(u * 13 - p.phase * 23))) /
      Math.max(0.55, Math.hypot(dx, dy));
    const j = i * 4;
    vertices[j] = x + dy * radius;
    vertices[j + 1] = Math.min(p.floor, y - dx * radius);
    vertices[j + 2] = x - dy * radius;
    vertices[j + 3] = Math.min(p.floor, y + dx * radius);
  }
  return { x, y };
}

function velocity(w: CrashFrame) {
  const vx = w.velocityX ?? 0,
    vy = w.velocityY ?? 0;
  return { wind: vx / Math.hypot(1070, vx), drag: -vy / Math.hypot(1170, vy) };
}

function pulse(shot: ArcadeShot, b: Socket, w: CrashFrame, seed: number) {
  const pose = w.tumble;
  if (!pose || pose.tear.severed !== undefined) return;
  const wound = pose.tear;
  const t = w.time - wound.opened;
  const beat = t * (0.94 + noise(seed, 345) * 0.43);
  const u = beat - Math.floor(beat);
  const swell = smoothStep(0, 0.18, u) * (1 - smoothStep(0.32, 0.91, u));
  const angle = pose.angle + (wound.leg % 2 ? 2.42 : 3.51);
  const x = b.x + 35 * b.scale * Math.cos(angle);
  const y = Math.min(b.floor - 9, b.y + 32 * b.scale * Math.sin(angle));
  const jolt = wound.jolt;
  const jab = jolt ? 1 - smoothStep(0.07, 0.52, w.time - jolt.at) : 0;
  const pressure = Math.max(swell, jab);
  const unit = Math.min(shot.w, shot.h, 705);
  const length = unit * (0.04 + 0.43 * pressure + 0.035 * wound.level);
  const flow = 0.048 + 0.073 * pressure;
  return {
    x,
    y,
    floor: b.floor,
    phase: t,
    angle,
    spin: 1.56 * Math.tanh(pose.spin * 0.17),
    ...velocity(w),
    length,
    girth: flow * unit,
    alpha: smoothStep(0, 0.21, t) * (0.47 + 0.53 * pressure),
  };
}

/** A batched, textured mesh follows the pressure pulse in the torn
 * flank. It never allocates a drawing surface or samples a previous paint. */
export class BloodJet {
  readonly view = new Mesh({
    label: 'arterial-spray',
    geometry: sheet(),
    texture: Texture.EMPTY,
  });
  constructor() {
    this.view.visible = false;
  }
  draw(p: Players, shot: ArcadeShot, b: Socket, w: CrashFrame, seed: number) {
    this.fire(p, pulse(shot, b, w, seed));
  }
  fire(p: Players, wet?: Pressure & { alpha: number }) {
    const art = p.art.artery;
    this.view.visible = false;
    if (p.gentle || !art || !wet || wet.alpha < 0.02) return;
    this.view.visible = true;
    this.view.alpha = wet.alpha;
    this.view.texture = art;
    const g = this.view.geometry;
    const end = trail(g.positions, wet);
    g.getBuffer('aPosition').update();
    scatter(p, wet, end.x, end.y);
  }
  dispose() {
    this.view.geometry.destroy(true);
    this.view.destroy();
  }
}

function scatter(p: Players, base: Pressure, x: number, y: number) {
  const count = Math.round(3 + 6 * p.density);
  const spin = base.angle - base.spin;
  for (let i = 0; i < count; i++) {
    const t = (base.phase * 2.38 + i / count) % 1;
    const a = spin + noise(397, i) - 0.5;
    const dx = Math.cos(a) - base.wind;
    const dy = Math.sin(a) + 0.65 + base.drag + t;
    const reach = (0.19 + 0.79 * t) * base.length;
    const yy = Math.min(base.floor, y + reach * dy);
    const size = base.girth * (i % 2 === 0 ? 0.28 : 0.42);
    p.print(
      'droplet',
      x + reach * dx,
      yy,
      size,
      Math.atan2(dy, dx) - 1.57,
      1 - t,
      1,
      1.4 - t * 0.58,
    );
  }
}
