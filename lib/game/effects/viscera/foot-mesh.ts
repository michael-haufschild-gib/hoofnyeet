import type { Foot } from '../../catalogue/shoes/footwear';
import { smoothStep } from '../../weather/clock';

// Follow the painted folds. Each seam runs from the knuckle through the
// gap between two nails to clear pixels. The far side of that same seam
// has its own vertices, so the toes separate instead of stretching a web.
type Seam = readonly [number, number, number, number, number, number];
const seams: Partial<Record<Foot, readonly Seam[]>> = {
  jurassic: [
    [86, 170, 101, 211, 112, 241],
    [123, 171, 146, 202, 163, 241],
    [147, 162, 175, 193, 191, 238],
    [169, 154, 199, 187, 220, 231],
    [191, 147, 221, 176, 246, 210],
    [256, 144, 256, 179, 256, 205],
  ],
  gut: [
    [69, 159, 88, 209, 104, 244],
    [110, 163, 142, 202, 151, 240],
    [139, 154, 166, 191, 184, 238],
    [166, 141, 194, 171, 209, 228],
    [172, 75, 183, 147, 222, 220],
    [256, 71, 256, 121, 256, 181],
  ],
  afterlife: [
    [66, 157, 89, 192, 131, 243],
    [81, 144, 117, 184, 163, 233],
    [103, 132, 146, 176, 187, 229],
    [119, 119, 170, 166, 205, 227],
    [136, 111, 198, 160, 227, 217],
    [256, 102, 256, 135, 256, 218],
  ],
  morgue: [
    [81, 161, 105, 199, 117, 237],
    [123, 160, 148, 199, 151, 234],
    [146, 144, 170, 185, 176, 231],
    [164, 136, 190, 178, 201, 227],
    [194, 123, 215, 163, 229, 186],
    [256, 110, 256, 156, 256, 199],
  ],
  hatchery: [
    [44, 168, 57, 211, 70, 241],
    [68, 164, 98, 192, 137, 231],
    [110, 151, 167, 183, 215, 208],
    [256, 128, 256, 166, 256, 195],
  ],
  aviary: [
    [55, 151, 77, 202, 96, 236],
    [109, 151, 141, 178, 167, 220],
    [135, 139, 176, 159, 224, 192],
    [256, 118, 256, 145, 256, 180],
  ],
  pigeon: [
    [48, 137, 43, 175, 22, 222],
    [75, 142, 73, 181, 77, 220],
    [104, 134, 138, 184, 157, 227],
    [126, 121, 177, 163, 206, 194],
    [256, 88, 256, 155, 256, 191],
  ],
  zombie: [
    [54, 172, 68, 207, 76, 237],
    [94, 170, 107, 195, 111, 238],
    [120, 166, 134, 202, 146, 242],
    [141, 158, 166, 193, 180, 236],
    [165, 148, 201, 178, 218, 227],
    [256, 136, 256, 170, 256, 221],
  ],
  flakes: [
    [77, 166, 85, 199, 94, 233],
    [117, 164, 131, 200, 138, 240],
    [142, 154, 159, 188, 167, 239],
    [164, 141, 182, 189, 191, 232],
    [184, 132, 202, 177, 223, 218],
    [256, 118, 256, 168, 256, 195],
  ],
  director: [
    [62, 164, 83, 201, 90, 238],
    [102, 165, 131, 207, 139, 241],
    [127, 149, 157, 194, 170, 233],
    [151, 143, 187, 186, 204, 231],
    [175, 128, 211, 171, 229, 207],
    [256, 114, 256, 156, 256, 190],
  ],
};

interface Point {
  x: number;
  y: number;
}
interface Pin extends Point {
  bone: number;
  weight: number;
}
type Index = Record<string, number>;
type Bone = { name: string; parent?: string; x: number; y: number };
type Outline = { ids: Index; origin: Point[]; bones: Bone[] };

// A 256 px authoring square, grounded eight pixels above the bottom.
// Spine is Y up. Child origins use their parent's setup coordinates.
function skeleton() {
  const rig: Outline = { ids: {}, bones: [], origin: [] };
  function pin(name: string, x: number, y: number, parent?: string) {
    const joint = parent ? rig.origin[rig.ids[parent] ?? -1] : undefined;
    rig.ids[name] = rig.bones.length;
    rig.origin.push({ x, y });
    rig.bones.push({
      name,
      parent,
      x: x - (joint?.x ?? 128),
      y: (joint?.y ?? 248) - y,
    });
  }
  pin('root', 128, 248);
  pin('tread', 128, 248, 'root');
  pin('heel', 58, 222, 'tread');
  pin('ankle', 67, 150, 'heel');
  pin('ball', 137, 222, 'tread');
  pin('cap', 182, 212, 'ball');
  pin('tongue', 120, 168, 'ball');
  return { rig, pin };
}
function bind(
  rig: Outline,
  x: number,
  y: number,
  name: string,
  weight = 1,
): Pin {
  const bone = rig.ids[name];
  const at = rig.origin[bone ?? -1];
  if (bone === undefined || !at) throw Error('Unknown foot bone ' + name);
  return { bone, x: x - at.x, y: at.y - y, weight };
}

function weights(rig: Outline, x: number, y: number) {
  // Let the whole rim follow the shin. Blending it into the tongue as
  // heavily as the laces would kink the cuff into a V on the pull.
  const shaft = smoothStep(168, 87, y);
  const front = smoothStep(75 + 56 * shaft, 168 + 49 * shaft, x);
  const cap = smoothStep(132, 232, x);
  const up = smoothStep(233, 115, y);
  return [
    bind(rig, x, y, 'heel', (1 - front) * (1 - up)),
    bind(rig, x, y, 'ankle', (1 - front) * up),
    bind(rig, x, y, 'ball', front * (1 - up) * (1 - cap)),
    bind(rig, x, y, 'cap', front * cap),
    bind(rig, x, y, 'tongue', front * up * (1 - cap)),
  ].filter(({ weight }) => weight > 0);
}

class Surface {
  readonly uvs: number[] = [];
  readonly vertices: number[] = [];
  readonly triangles: number[] = [];
  private readonly rig: Outline;
  constructor(rig: Outline) {
    this.rig = rig;
  }

  point(x: number, y: number, link?: string) {
    const links = link ? [bind(this.rig, x, y, link)] : weights(this.rig, x, y);
    const n = this.uvs.length / 2;
    this.uvs.push(x / 256, y / 256);
    this.vertices.push(links.length);
    for (const p of links) this.vertices.push(p.bone, p.x, p.y, p.weight);
    return n;
  }

  // For each common edge, stitch one quad between the previous row
  // and the new row in the same winding order.
  join(before: number[], after: number[]) {
    for (let i = 1; i < after.length; i++) {
      const a = before[i - 1],
        b = before[i],
        c = after[i - 1],
        d = after[i];
      if (
        a === undefined ||
        b === undefined ||
        c === undefined ||
        d === undefined
      )
        throw Error('Incomplete foot mesh');
      this.triangles.push(a, d, b, a, c, d);
    }
    return after;
  }
  square() {
    let row: number[] = [];
    for (const y of [0, 40, 82, 122, 159, 181, 202, 224, 238, 256]) {
      const next = [0, 42, 75, 103, 128, 151, 181, 211, 237, 256].map((x) =>
        this.point(x, y),
      );
      row = row.length ? this.join(row, next) : next;
    }
  }
}

// Editor imports expect the boundary loop first, clockwise in UV space.
// Duplicated seam tips stay interior so their bone weights stay independent.
function boundary(u = 0, v = 0) {
  if (!v) return u;
  if (u === 1) return 1 + v;
  if (v === 1) return 3 - u;
  if (!u) return 4 - v;
  return Infinity;
}

/** Put the hull first for Spine editor imports of both weighted prints. */
export function serialize(
  sheet: Pick<Surface, 'uvs' | 'vertices' | 'triangles'>,
) {
  const remaining = new Set<number>();
  const outline = new Map<number, number>();
  const locations = [];
  let j = 0;
  for (let i = 0; i < sheet.uvs.length / 2; i++) {
    const side = boundary(sheet.uvs[2 * i], sheet.uvs[2 * i + 1]);
    if (side !== Infinity && !outline.has(side)) outline.set(side, i);
    else remaining.add(i);
    locations.push(j);
    j += 1 + 4 * (sheet.vertices[j] ?? 0);
  }
  const edge = Array.from(outline)
    .sort(([a], [b]) => a - b)
    .map(([, i]) => i);
  const newIds: number[] = [],
    vertices: number[] = [],
    uvs: number[] = [];
  for (const i of [...edge, ...remaining]) {
    newIds[i] = uvs.length / 2;
    uvs.push(...sheet.uvs.slice(2 * i, 2 * i + 2));
    vertices.push(...sheet.vertices.slice(locations[i], locations[i + 1]));
  }
  return {
    uvs,
    vertices,
    hull: edge.length,
    triangles: sheet.triangles.map((i) => newIds[i] ?? 0),
  };
}

function lower(edge: Seam, level: number): Point {
  if (!level) return { x: edge[2], y: edge[3] };
  if (level === 1) return { x: edge[4], y: edge[5] };
  return { x: edge[4], y: 256 };
}

function toes(
  sheet: Surface,
  lines: readonly Seam[],
  pin: ReturnType<typeof skeleton>['pin'],
) {
  const start = lines[0];
  if (!start) return;
  const rear = [0, 0.38, 0.75];
  const arch = rear.map((f) => [f * start[0], start[1]] as const);
  const anchors = [...arch, ...lines];
  const knuckles = anchors.map(([x, y]) => sheet.point(x, y));
  let row = knuckles;
  for (const u of [0.72, 0.39, 0]) {
    const upper = anchors.map(([x, y]) => sheet.point(x, y * u));
    sheet.join(upper, row);
    row = upper;
  }
  let heel = knuckles.slice(0, rear.length + 1);
  for (let level = 0; level < 3; level++) {
    const { x, y } = lower(start, level);
    heel = sheet.join(
      heel,
      [...rear, 1].map((f) => sheet.point(x * f, y)),
    );
  }
  for (const [i, edge] of lines.entries()) {
    const right = lines[i + 1];
    if (!right) break;
    const name = 'digit' + i;
    const x = (edge[0] + right[0]) / 2,
      y = (edge[1] + right[1]) / 2;
    pin(name, x, y, 'ball');
    pin(
      'nail' + i,
      (edge[2] + right[2] + edge[4] + right[4]) / 4,
      (edge[3] + right[3] + edge[5] + right[5]) / 4,
      name,
    );
    let strip = knuckles.slice(rear.length + i, rear.length + i + 2);
    for (let level = 0; level < 3; level++) {
      const points = [edge, right].map((line) => {
        const at = lower(line, level);
        return sheet.point(at.x, at.y, name);
      });
      strip = sheet.join(strip, points);
    }
  }
}

/** Bare feet and paws bend at their own toes, so only their own drawing fits. */
export function hasToes(id: Foot) {
  return !!seams[id];
}

/** Fit the same flexible ankle and sole to a 256 px drawing. Feet with
 * exposed toes have independent distal strips and nail sockets. */
export function footMesh(id: Foot) {
  const { rig, pin } = skeleton();
  const sheet = new Surface(rig);
  const lines = seams[id];
  if (lines) toes(sheet, lines, pin);
  else sheet.square();
  const mesh = {
    type: 'mesh',
    path: 'stomp-' + id,
    width: 256,
    height: 256,
    ...serialize(sheet),
  };
  return { bones: rig.bones, digits: lines ? lines.length - 1 : 0, mesh };
}
