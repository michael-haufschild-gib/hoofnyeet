import {
  Container,
  Mesh,
  MeshGeometry,
  Rectangle,
  type Renderer,
  Texture,
} from 'pixi.js';
import { noise } from '../catalogue/escalation';
import { INK } from '../crew/ink';
import { warmTexture } from '../effects/shaders/texture-print';

const COLUMNS = 4;
const ROWS = 3;
/** Teeth along one side of a piece. */
const TEETH = 4;

/** One piece of a broken drawing. Its centre runs from -0.5 to 0.5 and the
 * corners are offsets from there, as x and y pairs, the centre first. */
export interface Splinter {
  x: number;
  y: number;
  corners: readonly number[];
  seed: number;
}

type Point = readonly [x: number, y: number];

// Points inside the sheet wander. The outline stays put.
function grain(column: number, row: number): Point {
  const id = row * 31 + column;
  const loose = (at: number, last: number, salt: number) =>
    at === 0 || at === last ? 0 : (noise(id, salt) - 0.5) * 0.7;
  return [
    (column + loose(column, COLUMNS, 1)) / COLUMNS - 0.5,
    (row + loose(row, ROWS, 2)) / ROWS - 0.5,
  ];
}

/** A torn edge, the same seen from both of its pieces. */
function tear(from: Point, to: Point, id: number) {
  return Array.from({ length: TEETH }, (_, i): Point => {
    const along = i / TEETH;
    const bite = i
      ? (noise(id, 20 + i) * 0.5 + 0.5) * (i % 2 ? 0.13 : -0.13)
      : 0;
    return [
      from[0] + (to[0] - from[0]) * along - (to[1] - from[1]) * bite,
      from[1] + (to[1] - from[1]) * along + (to[0] - from[0]) * bite,
    ];
  });
}

/** The same edge walked the other way round. */
function back(from: Point, to: Point, id: number) {
  const [first, ...rest] = tear(to, from, id);
  return first ? [from, ...rest.reverse()] : [];
}

function splinter(points: readonly Point[], seed: number): Splinter {
  const x = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const y = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const rim = points.flatMap((p) => [p[0] - x, p[1] - y]);
  return { x, y, corners: [0, 0, ...rim], seed };
}

function shatter() {
  return Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const column = i % COLUMNS;
    const row = Math.floor(i / COLUMNS);
    const a = grain(column, row);
    const b = grain(column + 1, row);
    const c = grain(column + 1, row + 1);
    const d = grain(column, row + 1);
    const across = row * 10 + column;
    const down = 100 + row * 10 + column;
    return splinter(
      [
        ...tear(a, b, across),
        ...tear(b, c, down + 1),
        ...back(c, d, across + 10),
        ...back(d, a, down),
      ],
      i,
    );
  });
}

/** Every drawing breaks along the same cracks. */
export const SPLINTERS: readonly Splinter[] = shatter();

function sheet() {
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const { x, y, corners } of SPLINTERS) {
    const hub = uvs.length / 2;
    const rim = corners.length / 2 - 1;
    for (let i = 0; i < corners.length; i += 2)
      uvs.push(x + (corners[i] ?? 0) + 0.5, y + (corners[i + 1] ?? 0) + 0.5);
    for (let i = 0; i < rim; i++)
      indices.push(hub, hub + 1 + i, hub + 1 + ((i + 1) % rim));
  }
  const geometry = new MeshGeometry({
    positions: new Float32Array(uvs.length),
    uvs: new Float32Array(uvs),
    // Assigning the short indices afterwards also updates the byte size.
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array(indices);
  return geometry;
}

/** Thickness of the ink around each piece, in world units. */
const INK_LINE = 6;

/** One drawing in pieces: a dark copy of every piece first, a little larger,
 * then the pieces themselves. Both are cut from the drawing, so empty paper
 * stays empty. */
class Wreck {
  readonly view = new Container();
  private readonly ink: Mesh<MeshGeometry>;
  private readonly paint: Mesh<MeshGeometry>;
  private cursor = 0;
  private wide = 1;
  private high = 1;

  constructor(texture: Texture) {
    this.ink = new Mesh({ geometry: sheet(), texture });
    this.ink.tint = INK.plum;
    this.paint = new Mesh({ geometry: sheet(), texture });
    this.view.addChild(this.ink, this.paint);
  }

  open(texture: Texture, x: number, size: number) {
    const scale = size / Math.max(texture.width, texture.height);
    this.ink.texture = texture;
    this.paint.texture = texture;
    this.view.position.x = x;
    this.wide = texture.width * scale;
    this.high = texture.height * scale;
    this.cursor = 0;
  }

  /** Pose the next splinter in line, relative to where the drawing stood. */
  place(piece: Splinter, x: number, y: number, grow: number, angle: number) {
    const paint = this.paint.geometry.positions;
    const ink = this.ink.geometry.positions;
    const cos = Math.cos(angle) * grow;
    const sin = Math.sin(angle) * grow;
    for (let i = 0; i < piece.corners.length; i += 2) {
      const dx = (piece.corners[i] ?? 0) * this.wide;
      const dy = (piece.corners[i + 1] ?? 0) * this.high;
      const reach = Math.hypot(dx, dy);
      const rim = reach ? 1 + INK_LINE / reach : 1;
      const px = dx * cos - dy * sin;
      const py = dx * sin + dy * cos;
      ink[this.cursor] = x + px * rim;
      paint[this.cursor++] = x + px;
      ink[this.cursor] = y + py * rim;
      paint[this.cursor++] = y + py;
    }
  }

  close() {
    this.view.visible = true;
    this.ink.geometry.getBuffer('aPosition').update();
    this.paint.geometry.getBuffer('aPosition').update();
  }

  dispose() {
    this.ink.geometry.destroy(true);
    this.paint.geometry.destroy(true);
    this.view.destroy({ children: true });
  }
}

/** A few drawings can be in the air at once. */
export class Fracture {
  readonly view = new Container({ label: 'mayhem-splinters' });
  private readonly wrecks: Wreck[] = [];
  private used = 0;

  /** Pixi compiles its own mesh program on the first one it draws. */
  prepare(renderer: Renderer) {
    const probe = new Wreck(Texture.WHITE);
    probe.open(Texture.WHITE, 0, 12);
    for (const piece of SPLINTERS)
      probe.place(piece, piece.x * 12, piece.y * 12, 1, 0);
    probe.close();
    try {
      warmTexture(renderer, {
        target: probe.view,
        frame: new Rectangle(-8, -8, 16, 16),
        resolution: 1,
      });
    } finally {
      probe.dispose();
    }
  }

  begin() {
    this.used = 0;
  }

  take(texture: Texture, x: number, size: number) {
    const wreck = (this.wrecks[this.used] ??= new Wreck(texture));
    this.used++;
    if (!wreck.view.parent) this.view.addChild(wreck.view);
    wreck.open(texture, x, size);
    return wreck;
  }

  end() {
    for (const { view } of this.wrecks.slice(this.used)) view.visible = false;
  }

  dispose() {
    for (const wreck of this.wrecks) wreck.dispose();
    this.view.destroy();
  }
}
