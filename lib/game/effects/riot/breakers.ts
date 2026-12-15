import { smoothStep } from '../../weather/clock';
import { type Action, type Scene, socket } from './scene';

interface Dancer {
  scene: Scene;
  member: number;
  x: number;
  y: number;
  size: number;
  roll: number;
  sin: number;
  cos: number;
  beat: number;
  alpha: number;
  reverse: number;
}

/** Distance along the spine and across it becomes a joint in the room. */
function body(
  b: Dancer,
  name: string,
  x: number,
  y: number,
  diameter: number,
  tilt: number,
  turn = 1,
) {
  const u = b.x + b.size * (x * b.cos - y * b.sin);
  const v = b.y + b.size * (x * b.sin + y * b.cos);
  b.scene.back.print(
    name,
    u,
    v,
    diameter * b.size,
    b.roll + tilt,
    b.alpha,
    b.reverse * turn,
  );
}

function leg(b: Dancer, side: number) {
  const turn = b.beat + side * 1.37;
  const sweep = 0.71 + 0.64 * Math.sin(turn);
  const shin = side * (sweep - 0.62 + 0.39 * Math.sin(turn * 1.5));
  const u = side * 0.064,
    v = 0.13;
  const dx = Math.sin(sweep) * side * 0.23;
  const dy = Math.cos(sweep) * 0.23;
  const foot = Math.sin(shin) * 0.24,
    heel = Math.cos(shin) * 0.24;
  body(b, 'bone', u + dx / 2, v + dy / 2, 0.32, 1.91 - side * sweep);
  body(b, 'bone', u + dx + foot / 2, v + dy + heel / 2, 0.31, 1.91 - shin);
  if (b.member === 0 && side === 1 && b.scene.age > 0.81) return;
  body(b, 'sneaker', u + dx + foot, v + dy + heel, 0.31, -shin * 0.43, side);
}
function arm(b: Dancer, side: number) {
  const shoulder = side * 0.12;
  const tilt = 0.29 + Math.sin(b.beat + side * 2) * 0.82;
  const dx = side * 0.28 * Math.cos(tilt),
    dy = 0.28 * Math.sin(tilt);
  body(b, 'bone', shoulder + dx / 2, -0.149 + dy / 2, 0.33, 0.29 + side * tilt);
  body(b, 'horns', shoulder + dx, -0.149 + dy, 0.235, 0.48 * side + tilt, side);
}

function dancer(scene: Scene, member: number) {
  const { x, y, age, alpha, r } = scene;
  const time = age - Math.abs(member - 1) * 0.075;
  if (time < 0) return;
  const side = member - 1;
  const move = smoothStep(0, 0.19, time);
  const beat = time * 10.4 + side * 2.2;
  const launch = smoothStep(0.16, 0.57, time);
  const rock = 0.23 * Math.sin(beat);
  const roll =
    member === 1
      ? Math.PI * launch + 0.137 * Math.sin(beat * 2)
      : side * (rock + launch * (member === 0 ? 1.13 : time * 5.4));
  const flip = member === 1 ? Math.cos(time * 18.4) : 1;
  const b: Dancer = {
    scene,
    member,
    x: x + side * r * (1.03 + (1 - move) * 1.85) + r * rock * 0.53,
    y: y - r * (0.83 + 0.22 * Math.abs(Math.sin(beat * 0.5)) + launch * 0.16),
    size: r * (member === 1 ? 1.29 : 1.02),
    roll,
    sin: Math.sin(roll),
    cos: Math.cos(roll),
    beat,
    alpha: alpha * move,
    reverse: flip < 0 ? -1 : 1,
  };
  arm(b, -1);
  leg(b, 1);
  leg(b, -1);
  body(b, 'bling', 0, -0.035, 0.44, rock);
  arm(b, 1);
  if (member !== 2 || age < 1.51)
    body(b, 'breaker', 0, -0.36, 0.51, 0.14 * rock);
  else body(b, 'quaver', 0, -0.43, 0.23, -rock);
}

/** Three intact dancers and two loose parts. The centre dancer flips into
 * a headspin, the wings kick and windmill on opposite sides. */
export const discotheque: Action = (d) => {
  const radio = socket(d);
  if (radio) d.lights.paint(d, 'music', radio.x, radio.y, 1.37 * d.r, 1);
  dancer(d, 0);
  dancer(d, 2);
  dancer(d, 1);
};
