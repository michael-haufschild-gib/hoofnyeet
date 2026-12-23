import type { Cutaway } from '../../crash/injury/atlas';
import { portions, tissue } from './seams';
import { LEG_HIPS } from '../geometry';
import { serialize } from '../../effects/viscera/foot-mesh';
import { smoothStep } from '../../weather/clock';

interface Pin {
  name: string;
  x: number;
  y: number;
  parent?: string;
}
const pins: Pin[] = [];
function pin(name: string, x: number, y: number, parent?: string) {
  pins.push({ name, x, y, parent });
}
pin('root', 0, 0);
pin('ribs', 0, 0, 'root');
pin('rump', -32, -3, 'ribs');
pin('brisket', 32, -6, 'ribs');
pin('belly', 0, 18, 'ribs');
for (const name of portions) pin(name, 0, 0, 'ribs');
pin('tail', -42, -10, 'rump');
pin('locks', -64, -3, 'tail');
pin('tip', -66, 12, 'locks');
for (const { key, x, y } of LEG_HIPS) {
  pin(key, x, y, x > 0 ? 'brisket' : 'rump');
  pin(key + 'Knee', x, y + 23, key);
  pin(key + 'Ankle', x, y + 39, key + 'Knee');
}
// Two strands can whip in opposite directions. The last one holds
// the escaping organ, whose reaction also deforms its own cheeks.
pin('seam', -21, 13, 'ribs');
pin('fold', -21, 36, 'seam');
pin('rag', -21, 57, 'fold');
pin('pore', -7, -12, 'ribs');
pin('arc', -7, -36, 'pore');
pin('jet', -7, -55, 'arc');
pin('guest', -72, -46, 'root');
pin('brows', -72, -60, 'guest');
pin('chin', -72, -32, 'guest');

function find(key: string) {
  const p = pins.find((b) => b.name === key);
  if (!p) throw Error('No hinge ' + key);
  return p;
}

/** Parent-relative offsets in Spine setup pixels with positive Y pointing up. */
export const joints = pins.map(({ name, parent, x, y }) => {
  if (!parent) return { name };
  const p = find(parent);
  return { name, parent, x: x - p.x, y: p.y - y };
});

type Influence = [string, number][];
function vertex(data: number[], x: number, y: number, links: Influence) {
  const left = data.length;
  data.push(0);
  let count = 0;
  for (const [name, w] of links) {
    if (w <= 0.000001) continue;
    const p = find(name);
    data.push(pins.indexOf(p), x - p.x, p.y - y, w);
    count++;
  }
  if (!count) throw Error('Missing skin weight');
  data[left] = count;
}

function connect(
  faces: number[],
  a: number,
  across: number,
  i: number,
  j: number,
) {
  if (!i || !j) return;
  const b = a - across - 1;
  faces.push(b - 1, a, b, b - 1, a - 1, a);
}

function grid(
  x: number,
  y: number,
  width: number,
  height: number,
  uCount: number,
  vCount: number,
  weights: (u: number, v: number) => Influence,
) {
  const uvs: number[] = [],
    vertices: number[] = [],
    triangles: number[] = [];
  for (let j = 0; j <= vCount; j++) {
    const v = j / vCount;
    for (let i = 0; i <= uCount; i++) {
      const u = i / uCount;
      const a = uvs.length / 2;
      uvs.push(u, v);
      vertex(
        vertices,
        x + width * (u - 0.5),
        y + height * (v - 0.5),
        weights(u, v),
      );
      connect(triangles, a, uCount, i, j);
    }
  }
  return {
    type: 'mesh' as const,
    width,
    height,
    ...serialize({ vertices, uvs, triangles }),
  };
}

function viscera(u: number, v: number): Influence {
  const bulge =
    smoothStep(0.23, 0.92, v) * smoothStep(0.52, 0.12, Math.abs(u - 0.5));
  const left = smoothStep(0.54, 0.14, u) * (1 - bulge);
  const right = smoothStep(0.46, 0.86, u) * (1 - bulge);
  return [
    ['ribs', 1 - bulge - left - right],
    ['belly', bulge],
    ['rump', left],
    ['brisket', right],
  ];
}

function slack(u: number, v: number, flex: number, name: string) {
  const weights = viscera(u, v);
  for (const link of weights) link[1] *= 1 - flex;
  weights.push([name, flex]);
  return weights;
}

/** Weighted torso with matching UVs but independent influences along each seam. */
export function divideFlank(id: Cutaway) {
  const uvs: number[] = [],
    vertices: number[] = [],
    triangles: number[] = [];
  for (const { name, point, across, down } of tissue(id)) {
    for (let j = 0; j <= down; j++) {
      for (let i = 0; i <= across; i++) {
        const { u, v, flex } = point(i / across, j / down);
        const weights = slack(u, v, flex, name);
        const a = uvs.length / 2;
        uvs.push(u, v);
        vertex(vertices, (u - 0.5) * 115, (v - 0.5) * 80, weights);
        connect(triangles, a, across, i, j);
      }
    }
  }
  return {
    type: 'mesh' as const,
    width: 115,
    height: 80,
    ...serialize({ uvs, vertices, triangles }),
  };
}

function linkage(base: string, mid: string, end: string, up = false) {
  return (_: number, v: number): Influence => {
    const t = up ? 1 - v : v;
    const a = smoothStep(0.58, 0.17, t),
      b = smoothStep(0.49, 0.88, t);
    return [
      [base, a],
      [mid, 1 - a - b],
      [end, b],
    ];
  };
}

/** Intact flank and articulated appendages in the shared Spine bind pose. */
export function bindTumble() {
  const shanks = LEG_HIPS.map(({ key, x, y }) =>
    grid(x, y + 24, 25, 62, 3, 7, linkage(key, key + 'Knee', key + 'Ankle')),
  );
  return {
    flank: grid(0, 0, 115, 80, 9, 7, viscera),
    tail: grid(-63, -1, 46, 69, 4, 7, linkage('tail', 'locks', 'tip')),
    shanks,
    ribbon: grid(-21, 43, 27, 68, 3, 8, linkage('seam', 'fold', 'rag')),
    spray: grid(-7, -43, 33, 71, 3, 8, linkage('pore', 'arc', 'jet', true)),
    guest: grid(-72, -46, 71, 71, 6, 6, (_, v) => {
      const a = smoothStep(0.57, 0.17, v),
        b = smoothStep(0.51, 0.9, v);
      return [
        ['brows', a],
        ['guest', 1 - a - b],
        ['chin', b],
      ];
    }),
  };
}
