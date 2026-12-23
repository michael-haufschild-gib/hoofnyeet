/** One wheel revolution advances exactly 2π radii. All mounts use road pixels. */
export const axle = {
  width: 256,
  nose: 256 * 0.206,
  tail: -256 * 0.273,
  radius: 256 * 0.14,
};

/** Midpoint of the wheelbase, relative to the centre of the image. */
export const pivot = (axle.nose + axle.tail) * 0.5;

// Follow the two enamel arches, the footboard and both bumpers in the
// original left-facing plate. Leave the baked wheels entirely off the mesh.
const sill = [
  [0, 284],
  [38, 286],
  [63, 281],
  [69, 278],
  [73, 259],
  [83, 246],
  [96, 238],
  [109, 233],
  [125, 233],
  [140, 239],
  [154, 250],
  [163, 268],
  [168, 286],
  [180, 288],
  [208, 287],
  [235, 284],
  [261, 281],
  [265, 260],
  [270, 245],
  [279, 233],
  [292, 226],
  [305, 224],
  [318, 226],
  [332, 235],
  [342, 249],
  [349, 269],
  [353, 277],
  [391, 277],
] as const;

function shell(hull: number) {
  return {
    type: 'mesh',
    path: 'rescue',
    width: 391,
    height: 353,
    hull,
    uvs: new Array<number>(),
    vertices: new Array<number>(),
    triangles: new Array<number>(),
  };
}

/** Spine weighted plate. The roof follows the softer body spring while the
 * wheel wells and step stay with the axle carriage. UVs reverse the van. */
export function bodywork() {
  const mesh = shell(sill.length * 2);
  const k = axle.width / mesh.width;
  const n = sill.length;
  for (const [u] of sill) {
    mesh.uvs.push(u / mesh.width, 0);
    mesh.vertices.push(1, 2, (195.5 - u) * k - pivot, 289 * k - 144, 1);
  }
  for (let i = n - 1; i >= 0; i--) {
    const point = sill[i];
    if (!point) continue;
    const [u, v] = point;
    mesh.uvs.push(u / mesh.width, v / mesh.height);
    mesh.vertices.push(1, 1, (195.5 - u) * k - pivot, (289 - v) * k, 1);
    if (!i) continue;
    const b = 2 * n - i - 1;
    mesh.triangles.push(i - 1, b, i, i - 1, b + 1, b);
  }
  return mesh;
}

/** Cut the painted hub and rubber free of the arch. Keep the centre fixed
 * and let the axle squash perspective after the hub has spun. */
export function wheel(bone: number) {
  const sides = 28;
  const mesh = shell(sides);
  const pin = (c: number, s: number) => {
    mesh.uvs.push((116 - 45.5 * c) / mesh.width, (292 + 52 * s) / mesh.height);
    mesh.vertices.push(1, bone, c * axle.radius, -s * axle.radius, 1);
  };
  for (let i = 0; i < sides; i++) {
    const a = (2 * Math.PI * i) / sides;
    pin(Math.cos(a), Math.sin(a));
    mesh.triangles.push(sides, i, (i + 1) % sides);
  }
  pin(0, 0);
  return mesh;
}

/** Distances and wheel lifts are fractions of a van width. Ages are seconds
 * on the recorded clock. A negative contact age means the tyre is clean. */
export interface VanPose {
  readonly travel: number;
  readonly age: number;
  readonly nose: number;
  readonly tail: number;
  readonly frontAge: number;
  readonly rearAge: number;
  readonly frontTravel: number;
  readonly rearTravel: number;
  readonly gentle: boolean;
  readonly reduced: boolean;
}
