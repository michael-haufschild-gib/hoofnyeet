import { Graphics, type Mesh, Sprite, type Texture } from 'pixi.js';
import { ActLayer } from '../../effects/act-layer';
import { GoldRush } from '../../effects/gallop/jackpot';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { drawTrampoline, PLATE_HALF, type TrampolineBed } from '../trampoline';
import { strip } from '../ribbon';
import { Snapper } from './snapper';
import { JawSign } from './sign';
import { throat } from './throat';
import type { WorldView } from '../visibility';

const LINKS = 14;
const SURFACE = TRACK.surface;
const INK = 0x43132c;

/** Slide the knots, preserving the painted tooth spacing. The rubber tongue
 * keeps its depth while the row under it squashes flat against the springs. */
function loadPlate(plate: Mesh, bed: TrampolineBed, tongue: boolean, bite = 0) {
  const { positions, uvs } = plate.geometry;
  for (let k = -LINKS; k <= LINKS; k++) {
    const reach = k < 0 ? PLATE_HALF + bed.load : PLATE_HALF - bed.load;
    const x = bed.load + (k * reach) / LINKS;
    const y = bed.top(x);
    const i = (k + LINKS) * 4;
    positions[i] = positions[i + 2] = x;
    positions[i + 1] = tongue ? y : y + 6 - bite;
    positions[i + 3] = tongue ? y + bed.depth : bed.springFoot + 2;
    uvs[i] = uvs[i + 2] = 0.5 + x / (PLATE_HALF * 2);
    uvs[i + 1] = 0;
    uvs[i + 3] = 1;
  }
  plate.geometry.getBuffer('aPosition').update();
  plate.geometry.getBuffer('aUV').update();
}

/** Lower the jaw for a clack, throw it back for the tenor, then blow its
 * filling clean out. A failed jump plays the bellows instead. */
function jawGap(s: GameState, distanceToGreen: number, pulse: number) {
  const idle = 3 + pulse * 8;
  switch (s.phase) {
    case 'runup':
      return idle + 46 * (1 - smoothStep(0, 88, distanceToGreen));
    case 'approach':
      return 55 + 12 * smoothStep(0, 0.35, s.phaseTime);
    case 'compression':
      return (
        67 - 17 * Math.sin((Math.PI * s.phaseTime) / TRACK.compressionTime)
      );
    case 'flight':
      return (
        67 +
        20 * Math.sin(16 * Math.min(0.2, s.phaseTime)) -
        63 * smoothStep(0.12, 0.29, s.phaseTime) +
        pulse * 6
      );
    default:
      if (!s.failed) return idle;
      return (
        5 +
        56 * (1 - smoothStep(0.08, 0.29, s.phaseTime)) +
        32 * pulse * (1 - smoothStep(0.58, 1.2, s.phaseTime))
      );
  }
}

function toothTime(s: GameState, failure: boolean) {
  if (failure) return s.phaseTime - 0.28;
  return s.phase === 'flight' ? s.phaseTime : -1;
}

function spit(g: Graphics, t: number, backwards: boolean) {
  const dir = backwards ? -1 : 1;
  for (let i = 0; i < 9; i++) {
    const x = 49 + dir * t * (103 + i * 34);
    const y = -91 - t * (175 + ((i * 135) % 261)) + 525 * t * t;
    if (y > 0) continue;
    const radius = (3 + (i % 3) * 2) * (1 - smoothStep(0.29, 0.57, t));
    g.circle(x, y, radius)
      .fill(i % 2 === 0 ? 0xb5f6ff : 0xff6982)
      .stroke({ color: INK, width: 1.5 });
    g.circle(x - 1, y - 2, radius * 0.46).fill(0xfffdf2);
  }
}

/** The travelling set of false teeth is also the actual trampoline. Its
 * owner retains the atlas. Only the deforming geometry belongs to the act. */
export class Gnashers {
  readonly view = new ActLayer({
    label: 'wind-up-teeth',
    x: TRACK.trampoline,
    visible: false,
  });
  readonly sign = new JawSign();
  private readonly guests: Snapper;
  private readonly jackpot: GoldRush;
  private readonly throat = new Graphics();
  private readonly upper: Sprite;
  private readonly lower: Mesh;
  private readonly tongue: Mesh;
  private readonly shine = new Graphics();
  private readonly molar = new Sprite({
    label: 'loose-molar',
    anchor: 0.5,
    visible: false,
  });
  private readonly art: Record<string, Texture>;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.guests = new Snapper(art);
    this.jackpot = new GoldRush(art);
    const { upperPlate, lowerPlate, tongueBed } = art;
    if (!upperPlate || !lowerPlate || !tongueBed)
      throw new Error('Missing trampoline plates.');
    this.upper = new Sprite({
      label: 'upper-plate',
      texture: upperPlate,
      anchor: { x: 0.5, y: 1 },
    });
    this.upper.setSize(2 * PLATE_HALF, 45);
    this.lower = strip('lower-plate', lowerPlate, LINKS * 2);
    this.tongue = strip('tongue-bed', tongueBed, LINKS * 2);
    this.throat.context.batchMode = 'batch';
    this.shine.context.batchMode = 'batch';
    this.view.addChild(
      this.jackpot.view,
      this.sign.view,
      this.throat,
      this.lower,
      this.tongue,
      this.molar,
      this.upper,
      this.guests.view,
      this.shine,
    );
  }

  /** The bed and the lower jaw of a guest wear the same rig. */
  private dress(guest: ReturnType<Snapper['booked']>) {
    const { lowerPlate, tongueBed } = this.art;
    if (!lowerPlate || !tongueBed) return;
    this.upper.visible = !guest;
    this.lower.texture = guest?.lower ?? lowerPlate;
    this.tongue.texture = guest?.bed ?? tongueBed;
  }

  /** The dentures lose a filling. A guest coughs up its last meal. */
  private filling(
    s: GameState,
    time: number,
    reduced: boolean,
    snack?: Texture,
  ) {
    const failure = s.failed && s.phase === 'landing';
    const t = toothTime(s, failure);
    if (t >= 0) return this.eject(s, reduced ? Infinity : t, failure, snack);
    const { molar: m, upper } = this;
    const { tooth } = this.art;
    m.visible = !snack && !!tooth;
    if (!tooth) return;
    m.texture = tooth;
    m.setSize(16, 21);
    m.position.set(upper.x + 56, upper.y - 9 + 56 * upper.rotation);
    m.rotation = Math.PI + (reduced ? 0 : 0.06 * Math.sin(21 * time));
  }

  private eject(s: GameState, t: number, failure: boolean, snack?: Texture) {
    const m = this.molar;
    const print = snack ?? this.art.tooth;
    m.visible = !!print && t < 0.72;
    if (!m.visible || !print) return;
    m.texture = print;
    const swell = smoothStep(0, 0.11, t);
    if (snack) {
      m.setSize(30 + 32 * swell);
      m.height *= snack.height / snack.width;
    } else m.setSize(17 + 20 * swell, 1.2 * (17 + 20 * swell));
    const side = failure ? -1 : 1;
    const lift = failure ? 340 : 405 + 173 * s.quality;
    m.position.set(
      56 + side * t * 255,
      (failure ? -58 : -122) - t * lift + t * t * 690,
    );
    m.rotation = Math.PI + side * t * 14;
    m.visible = m.y < -6;
    if (t < 0.57) spit(this.shine, t, failure);
  }

  /** The gold tooth sparkles. */
  private twinkle({ x, y }: Sprite, time: number, reduced: boolean) {
    const size = reduced
      ? 4
      : 4 + 9 * Math.pow(0.5 + 0.5 * Math.cos(time * 9), 6);
    this.shine
      .star(x + 29, y - 16, 4, size, size * 0.26, 0.27)
      .fill(0xfffcab)
      .circle(x + 29, y - 16, size * 0.3)
      .fill(0xffffff);
  }

  draw(g: Graphics, s: GameState, reduced: boolean, view: WorldView) {
    const surface = drawTrampoline(g, s, reduced, view);
    if (!surface) return this.view.park();
    this.view.show();
    const { bed, distance: distanceToGreen } = surface;
    const time = s.sceneTime ?? s.time;
    const flutter = reduced ? 0 : Math.sin(17 * time);
    const gape = jawGap(s, distanceToGreen, flutter * flutter);
    const shake = reduced ? 0 : Math.sin(22 * time);
    const top = this.upper;
    top.position.set(shake * 3, SURFACE + 3 - gape);
    top.rotation = 0.035 * flutter;
    const guest = this.guests.booked(s.bill?.mouth);
    this.dress(guest);
    this.guests.draw(guest, top, s, { near: distanceToGreen, reduced });
    this.sign.draw(s, top, reduced, guest?.roof);
    this.jackpot.draw(s, reduced);
    this.throat.clear();
    throat(this.throat, top, gape, shake, guest?.id);
    loadPlate(this.lower, bed, false, guest ? 15 : 0);
    loadPlate(this.tongue, bed, true);
    this.shine.clear();
    this.filling(s, time, reduced, guest?.snack);
    if (!guest) this.twinkle(top, time, reduced);
  }

  dispose() {
    this.guests.dispose();
    this.tongue.geometry.destroy(true);
    this.lower.geometry.destroy(true);
  }
}
