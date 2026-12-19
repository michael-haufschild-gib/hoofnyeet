import { random } from '../content';
import { Mesh, MeshGeometry } from 'pixi.js';
import { SCENE_MESH_VERTEX } from '../effects/shaders/scene-mesh';
import {
  proceduralProgram,
  SceneShader,
} from '../effects/shaders/procedural-program';
import { smoothStep } from './clock';
import type { StormShot } from './framing';

const STROKE = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uReply;
uniform float uWater;
void main(){
  float edge=abs(vUV.x);
  float power=vUV.y;
  vec3 gas=mix(vec3(.19,.52,1.0),vec3(.88,.25,1.0),uReply);
  float core=1.0-smoothstep(.054,.114,edge);
  float falloff=1.0-smoothstep(.067,.29,edge);
  float glow=(1.0-edge)*(1.0-edge);
  vec3 spark=mix(gas,vec3(.61,.98,1.0),falloff);
  spark=mix(spark,vec3(1.0,.99,.86),core);
  float bolt=min(1.0,.64*glow+.62*falloff+core)*power;
  float rim=1.0-smoothstep(.58,.68,edge);
  vec3 water=mix(vec3(.12,.58,.96),vec3(.89,1.0,.98),1.0-smoothstep(.045,.16,abs(vUV.x+.24)));
  float alpha=mix(bolt,rim*.95*power,uWater);
  finalColor=vec4(mix(spark,water,uWater)*alpha,alpha)*vColor;
}
`;

const LINKS = 36;
const TWIG = 11;
const ROOTS = [5, 9, 13, 17, 23, 26, 30];
const KNOTS = LINKS + 1 + (TWIG + 1) * ROOTS.length;

function channelGeometry() {
  const indices: number[] = [];
  const uvs = new Float32Array(KNOTS * 4);
  for (let k = 0; k < KNOTS; k++) {
    const trunk = k <= LINKS;
    const i = k * 2;
    const j = (k - LINKS - 1) % (TWIG + 1);
    const power = trunk ? 1 : 0.89 * (1 - j / TWIG);
    uvs.set([-1, power, 1, power], k * 4);
    if (trunk ? k < LINKS : j !== TWIG)
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  }
  const geometry = new MeshGeometry({
    positions: new Float32Array(KNOTS * 4),
    uvs,
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array(indices);
  return geometry;
}

// Shared strip of repeatable displacement samples. Wide bends carry the
// finer breaks. A fresh contact can be reconstructed from its age alone.
const noise = (() => {
  const take = random(14643);
  return Float32Array.from({ length: 512 }, () => take() * 2 - 1);
})();
function arc(i: number, phase: number) {
  const j = (i + phase * 91) & 511;
  return noise[j] ?? 0;
}

interface Channel {
  dx: number;
  dy: number;
  span: number;
  radius: number;
  phase: number;
  liquid: boolean;
}

function forks(points: Float32Array, opts: Channel) {
  const { dx, dy, span, radius, phase, liquid } = opts;
  if (liquid) {
    points.fill(0, (LINKS + 1) * 4);
    return;
  }
  let out = (LINKS + 1) * 4;
  for (const [branch, start] of ROOTS.entries()) {
    const root = start * 4;
    const angle =
      ((branch % 2) * 2 - 1) * (0.45 + 0.39 * arc(branch + 55, phase));
    const scale = 0.25 + 0.094 * arc(branch + 14, phase);
    const reach = scale * Math.min(span, 355);
    const a = Math.cos(angle),
      b = Math.sin(angle);
    const ex = a * dx - b * dy,
      ey = a * dy + b * dx;
    const x = ((points[root] ?? 0) + (points[root + 2] ?? 0)) * 0.5;
    const y = ((points[root + 1] ?? 0) + (points[root + 3] ?? 0)) * 0.5;
    for (let j = 0; j <= TWIG; j++) {
      const t = j / TWIG;
      const kink =
        Math.min(1, j) * arc(j + branch * 233, phase + branch) * 0.113;
      const r = radius * (0.58 - 0.39 * t);
      const px = x + reach * (ex * t - ey * kink),
        py = y + reach * (ey * t + ex * kink);
      points[out++] = px + ey * r;
      points[out++] = py - ex * r;
      points[out++] = px - ey * r;
      points[out++] = py + ex * r;
    }
  }
}

function drawTrunk(points: Float32Array, opts: Channel, x: number, y: number) {
  const { dx, dy, phase, span, radius, liquid } = opts;
  const fold = Math.min(27, 0.105 * span);
  for (let i = 0; i <= LINKS; i++) {
    const t = i / LINKS;
    const lane = i * 0.15;
    const f = lane - Math.floor(lane);
    const coarse = arc(lane + 69, phase) * (1 - f) + arc(lane + 70, phase) * f;
    const shake =
      0.89 * coarse + 0.49 * arc(i, phase * 2) + 0.19 * arc(i * 7, phase);
    const tremor = liquid ? 0.06 * Math.sin(t * 27 - phase * 2) : shake;
    const kink = Math.min(t * 8, (1 - t) * 8, 1) * tremor * fold;
    const sag = liquid ? t * (1 - t) * Math.min(165, span) : 0;
    const px = x + dx * span * t - dy * kink;
    const py = y + dy * span * t + dx * kink + sag;
    const r = radius * (1 + 0.11 * arc(i, phase));
    points[i * 4] = px + dy * r;
    points[i * 4 + 1] = py - dx * r;
    points[i * 4 + 2] = px - dy * r;
    points[i * 4 + 3] = py + dx * r;
  }
}

function flightPath(shot: StormShot) {
  const { cloud, crown, tail, wet, returned, strike } = shot;
  const lip = { x: cloud.x, y: cloud.y + cloud.height * 0.254 };
  if (wet >= 0)
    return {
      start: lip,
      end: tail,
      t: wet,
      length: 0.46,
      liquid: true,
      reply: false,
    };
  if (returned >= 0)
    return {
      start: crown,
      end: lip,
      t: returned,
      length: 0.35,
      liquid: false,
      reply: true,
    };
  return {
    start: lip,
    end: crown,
    t: strike,
    length: 0.39,
    liquid: false,
    reply: false,
  };
}
/** One persistent mesh. The hot white filament and its penumbra share
 * geometry with seven offshoots. Later the same mouth spits a hose of water. */
export class Bolt {
  readonly view = new Mesh({
    geometry: channelGeometry(),
    label: 'weather-lightning',
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, STROKE),
      resources: {
        charge: {
          uReply: { value: 0, type: 'f32' },
          uWater: { value: 0, type: 'f32' },
        },
      },
    }),
  });

  draw(shot: StormShot, reduced: boolean) {
    const { start, end, t, length, liquid, reply } = flightPath(shot);
    this.view.visible = t >= 0 && t < length;
    if (!this.view.visible) return;
    const x = end.x - start.x,
      y = end.y - start.y;
    const hyp = Math.max(1, Math.hypot(x, y));
    const geometry = this.view.geometry;
    const shader = this.view.shader;
    if (!shader) return;
    const u = shader.resources.charge.uniforms;
    u.uReply = Number(reply);
    u.uWater = Number(liquid);
    const travel = smoothStep(-0.01, liquid ? 0.13 : 0.052, t);
    const opts = {
      dx: x / hyp,
      dy: y / hyp,
      span: hyp * travel,
      radius:
        Math.min(28, Math.max(12, shot.cloud.width * 0.087)) *
        (liquid ? 0.62 : 1),
      phase: reduced ? 2 : Math.floor(21 * t),
      liquid,
    };
    drawTrunk(geometry.positions, opts, start.x, start.y);
    forks(geometry.positions, opts);
    geometry.getBuffer('aPosition').update();
    this.view.alpha = (reduced ? 0.65 : 1) * (1 - smoothStep(0.138, length, t));
  }
}
