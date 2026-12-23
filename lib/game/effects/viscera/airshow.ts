import { smoothStep } from '../../weather/clock';
import { gout } from '../../acts/crossing';
import { Container, type Sprite, type Texture, type Renderer } from 'pixi.js';
import {
  pinAt,
  GUT_PINS,
  cargoFace,
  type Entrails,
} from '../../catalogue/encores/offal';
import type { GameState } from '../../game-state';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { Players } from '../gear/players';
import { pull, softTube } from './ribbon';

import { launchProps } from '../gallop/dentistry';
import { heckleInFlight } from './hecklers';

interface Stand {
  pony: Container;
  ponyParts: Record<string, Sprite>;
  budget: { density: number };
  framing: { safeTop: number; ground: number; subjectZoom?: number } | null;
  world: { x: number; y: number };
  w: number;
  h: number;
  gentle: boolean;
  reduced: boolean;
  zoom: number;
}

// The foreground lens can enlarge the pony without enlarging the world.
// Fit the swinging tip inside its own room. Fold the slack backward as the
// ground comes up. Never write magnification or HUD clearances into film.
function project(xy: Float32Array, r: Stand, cable: Entrails, zoom: number) {
  const centre = r.pony.x * r.zoom + r.world.x;
  const height = r.pony.y * r.zoom + r.world.y;
  const spare = cable.guest === 'parasol' ? 43 : 34;
  const left = spare - centre / zoom;
  const right = (r.w - centre) / zoom - spare;
  const top = ((r.framing?.safeTop ?? 0) - height) / zoom + spare;
  const ground = Math.min(r.h, r.framing?.ground ?? r.h);
  const bottom = (ground - height) / zoom - spare;
  const end = xy.length - 2;
  const x = pinAt(cable.xy, end);
  const y = pinAt(cable.xy, end + 1);
  const dy = Math.max(top, Math.min(bottom, y)) - y;
  const dx = Math.max(left, Math.min(right, x - Math.abs(dy) * 0.51)) - x;
  for (let i = 0; i <= end; i += 2) {
    const f = i / end;
    xy[i] = pinAt(cable.xy, i) + dx * f;
    xy[i + 1] = pinAt(cable.xy, i + 1) + dy * f * f;
  }
}

// Soft muscle folds travel towards the heavy end under tension, and
// bunch up when it doubles back. Leave both the sutures and the tip fixed.
function pleat(xy: Float32Array, age: number, kick: number) {
  const last = xy.length - 2;
  const dx = pinAt(xy, last) - pinAt(xy, 0);
  const dy = pinAt(xy, last + 1) - pinAt(xy, 1);
  const length = Math.hypot(dx, dy);
  const lift = 1 - Math.min(1, length / 162);
  const ripple =
    (Math.min(1, age * 5) * (8 + 14 * lift + 8 * kick)) / Math.max(length, 9);
  for (let i = 2; i < last; i += 2) {
    const u = i / last;
    const wave =
      Math.sin(u * 3.14159) * Math.sin(u * 15.6 - age * 8.7) * ripple;
    xy[i] = pinAt(xy, i) - dy * wave;
    xy[i + 1] = pinAt(xy, i + 1) + dx * wave;
  }
}

function trail(p: Players, xy: Float32Array, time: number, kick: number) {
  const number = Math.ceil((5 + kick * 7) * p.density);
  for (let i = 0; i < number; i++) {
    const u = (time * 2.15 + 0.389 * i) % 1;
    const j = 2 + 2 * ((i * 3) % (GUT_PINS - 2));
    const x = pinAt(xy, j) - u * (56 + 52 * kick);
    const y = pinAt(xy, j + 1) + u * (u * 98 - 38 * Math.cos(5 * i) * kick);
    p.print(
      i === 6 ? 'tooth' : 'droplet',
      x,
      y,
      (1 - u * u) * (15 + (i % 4) * 4.5),
      1.43 - u * 1.47,
      1 - u * u,
      1,
      0.96,
    );
  }
}

function onBoard(
  p: Players,
  s: GameState,
  rope: Entrails,
  xy: Float32Array,
  kick: number,
  reduced: boolean,
  open: number,
) {
  const { at } = rope;
  const time = s.phaseTime;
  const age = time - at;
  const i = xy.length - 2;
  const face = cargoFace(rope, time, s.y > -296 && s.vy > 0);
  const pop = Math.min(open, age * 6.3);
  const wobble = reduced ? 0 : Math.sin(age * 12);
  const growth = pop * (1 + 0.175 * Math.sin(pop * 3.14));
  const billow = 1 + 0.052 * wobble + 0.105 * kick;
  const tilt = Math.max(
    -0.74,
    Math.min(0.74, (pinAt(xy, i) - pinAt(xy, i - 2)) * 0.029),
  );
  const size = rope.guest === 'parasol' ? 84 : 66;
  p.print(
    'splat',
    pinAt(xy, 0),
    pinAt(xy, 1),
    (42 + 15 * kick) * growth,
    s.rotation + 0.91,
    0.94,
  );
  if (!reduced) trail(p, xy, age, kick);
  const art = p.art[face] ? face : 'heart';
  p.print(
    art,
    pinAt(xy, i),
    pinAt(xy, i + 1),
    size * growth,
    tilt + 0.133 * wobble,
    1,
    1,
    billow,
  );
  if (face === 'queasy') {
    p.print(
      'droplet',
      pinAt(xy, i) + size * 0.35,
      pinAt(xy, i + 1) - size * 0.36,
      13 + 3 * wobble,
      0.24,
      1,
      1,
      1,
      0x56ffff,
    );
  }
}

// The solver still runs from lift-off. Until the bite the entire
// passenger is inside. Unspool the live curve out of the actual seam.
function release(s: GameState, reduced: boolean) {
  if ((s.contentVersion ?? 0) < 11) return 1;
  return reduced ? 0 : smoothStep(gout.rise, gout.rise + 0.23, s.phaseTime);
}

function unfurl(line: Float32Array, open: number) {
  if (open === 1) return;
  const x = pinAt(line, 0);
  const y = pinAt(line, 1);
  for (let j = 2; j < line.length; j += 2) {
    line[j] = x + open * (pinAt(line, j) - x);
    line[j + 1] = y + open * (pinAt(line, j + 1) - y);
  }
}

function launching(s: GameState) {
  if (!s.vault) return false;
  if (s.phase === 'flight') return s.phaseTime < 0.58;
  return s.phase === 'approach' || s.phase === 'compression';
}

/** Pose the two ends of a deforming sausage in the same coordinate system
 * as the physical lead. Never include it in the camera's pony bounds. */
export class Airshow {
  readonly view = new Container({ label: 'stomach-churning' });
  private readonly rope = softTube(GUT_PINS);
  private readonly passengers: Players;
  private readonly print = new Float32Array(GUT_PINS * 2);
  private primed = false;

  constructor(art: Record<string, Texture>) {
    this.passengers = new Players(art, true);
    this.view.addChild(this.rope, this.passengers.view);
    this.view.visible = false;
  }

  draw(r: Stand, s: GameState) {
    const open = r.gentle ? 0 : release(s, r.reduced);
    const cable = open > 0 ? s.crew?.entrails : undefined;
    const vault = launching(s);
    if (!vault && ((!cable && !s.airAct) || s.phase !== 'flight')) {
      this.view.visible = false;
      return;
    }
    this.view.visible = true;
    this.view.position.set(r.pony.x, r.pony.y);
    const zoom =
      s.phase !== 'flight'
        ? r.zoom
        : Math.max(r.zoom, Math.min(1.71, r.framing?.subjectZoom ?? r.zoom));
    this.view.scale.set(zoom / r.zoom);
    this.passengers.begin(r.budget.density, r.gentle);
    this.rope.visible = !!cable;
    if (cable) this.unravel(r, s, cable, zoom, open);
    if (vault) launchProps(this.passengers, r, s, zoom);
    heckleInFlight(this.passengers, r, s, zoom);
    this.passengers.end();
  }
  private unravel(
    r: Stand,
    s: GameState,
    cable: Entrails,
    zoom: number,
    open: number,
  ) {
    const kick = r.reduced
      ? 0
      : Math.max(0, 1 - (s.phaseTime - cable.twitch) * 3.3);
    const age = r.reduced ? 0.17 : s.phaseTime - cable.at;
    project(this.print, r, cable, zoom);
    pleat(this.print, age, kick);
    unfurl(this.print, open);
    pull(this.rope, this.print, age, zoom, kick, s.bill?.wipeout);
    onBoard(this.passengers, s, cable, this.print, kick, r.reduced, open);
  }
  prepare(renderer: Renderer) {
    if (this.primed || !('gl' in renderer)) return;
    prepareMesh(renderer, this.rope);
    this.primed = true;
  }
  restoreGraphics() {
    this.primed = false;
    this.view.visible = false;
  }
  dispose() {
    this.rope.geometry.destroy(true);
    this.rope.shader?.destroy();
    this.passengers.dispose();
    this.view.destroy({ children: true });
  }
}
