import type { Foot } from '../../catalogue/shoes/footwear';
import marks from './foot-prints.json';

interface Surface {
  triangles: number[];
  uvs: number[];
}

function triangle(sheet: Surface, index: number) {
  const { triangles, uvs } = sheet;
  const i = 2 * (triangles[index] ?? 0);
  return { i, x: uvs[i] ?? 0, y: uvs[i + 1] ?? 0 };
}

// Only the mesh knows exactly where a long nail or a curling sole ends up.
// Resolve three UV locations to barycentric weights once at fitting time.
function attach(sheet: Surface, u: number, v: number) {
  for (let j = 0; j < sheet.triangles.length; j += 3) {
    const { i: a, x, y } = triangle(sheet, j);
    const next = triangle(sheet, j + 1);
    const last = triangle(sheet, j + 2);
    const b = next.i,
      c = last.i;
    const bx = next.x - x,
      by = next.y - y;
    const cx = last.x - x,
      cy = last.y - y;
    const area = bx * cy - cx * by;
    if (!area) continue;
    const wb = ((u - x) * cy - (v - y) * cx) / area;
    const wc = (bx * (v - y) - by * (u - x)) / area;
    const wa = 1 - wb - wc;
    if (Math.min(wa, wb, wc) < -0.00001) continue;
    return { a, b, c, wa, wb, wc, x: 0, y: 0 };
  }
  throw Error('Detached tread');
}

/** Each shoe owns three contacts. Their screen positions follow the same
 * triangles the GPU receives, including the splits between bare digits. */
export function tread(id: Foot, sheet: Surface) {
  const ink = marks[id];
  const contacts = [0, 2, 4].map((i) =>
    attach(sheet, (ink[i] ?? 0) / 256, (ink[i + 1] ?? 0) / 256),
  );
  return (p: Float32Array, width: number, height: number) => {
    for (const mark of contacts) {
      const { a, b, c, wa, wb, wc } = mark;
      mark.x = width * ((p[a] ?? 0) * wa + (p[b] ?? 0) * wb + (p[c] ?? 0) * wc);
      mark.y =
        height *
        ((p[a + 1] ?? 0) * wa + (p[b + 1] ?? 0) * wb + (p[c + 1] ?? 0) * wc);
    }
    return contacts;
  };
}
