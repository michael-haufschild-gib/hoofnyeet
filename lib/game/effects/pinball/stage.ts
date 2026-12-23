import { Container, Graphics, type Texture } from 'pixi.js';
import { ActLayer } from '../act-layer';
import type { Pinball } from '../../catalogue/crash-show';
import type { ArcadeShot } from '../../crew/sightlines';
import { INK } from '../../crew/ink';
import { smoothStep } from '../../weather/clock';
import {
  ballPose,
  smile,
  tablePose,
  type Inset,
  type TablePose,
} from './blocking';
import { dentist, sports, stain, type Props } from './props';
import { Cabinet, Paddle } from './rig';

class Spare {
  readonly view = new Container();
  private readonly mark: Graphics;
  private readonly face: Container;
  constructor(face: Container, gentle: boolean) {
    this.face = face;
    this.mark = stain(gentle);
    this.view.addChild(this.mark, this.face);
  }
  place(
    p: TablePose,
    x: number,
    y: number,
    angle: number,
    size: number,
    splat: boolean,
  ) {
    this.view.visible = true;
    this.view.position.set(x, y);
    const squash = splat ? p.motion * 0.12 : 0;
    const scale = size * p.layout.print;
    this.view.scale.set(
      scale * (1 + squash) * Math.min(1, (1.23 * p.layout.sy) / p.layout.sx),
      scale * (1 - squash),
    );
    this.mark.visible = splat;
    this.face.rotation = angle;
  }
}

// A small pressure jet on a swallow, a separate one on the glass.
function drop(gentle: boolean) {
  const art = new Graphics();
  if (gentle) return art.star(0, 0, 4, 11, 4).fill(INK.lemon);
  return art
    .roundRect(-3, -9, 6, 17, 3)
    .fill(0xea0840)
    .circle(0, -7, 6)
    .fill(0xea0840)
    .circle(-1, -9, 2.2)
    .fill(INK.cream);
}

class Spray {
  readonly view = new Container();
  private readonly drops: Graphics[];
  constructor(gentle: boolean) {
    this.drops = Array.from({ length: 9 }, () => drop(gentle));
    this.view.addChild(...this.drops);
  }
  draw(p: TablePose) {
    const miss = p.spill >= 0;
    const age = miss ? p.spill - 0.125 : p.pot;
    this.view.visible = !!p.motion && age >= 0 && age < 0.38;
    if (!this.view.visible) return;
    const u = age / 0.38;
    const radius = 42 + 100 * u;
    this.view.position.set(miss ? p.side * 66 : 0, miss ? 169 : 3);
    for (const [i, bead] of this.drops.entries()) {
      const a = (i - 4) * 0.35;
      const reach = radius * (0.73 + 0.21 * Math.cos(i * 13));
      const y = miss ? -1 : 1;
      bead.position.set(
        Math.sin(a) * reach,
        y * Math.cos(a) * reach + 29 * u * u,
      );
      bead.rotation = a * -y;
      bead.scale.set(1 - u * u);
    }
  }
}

class Machine {
  readonly view = new Container({ label: 'table' });
  readonly cabinet = new Cabinet();
  private readonly mouth = new Container();
  private readonly art: Props;
  private readonly tongue: Paddle;
  private readonly balls: Spare[];
  private readonly spray: Spray;
  constructor(art: Props, gentle: boolean) {
    this.art = art;
    this.tongue = new Paddle(art.flipper);
    this.balls = art.balls.map((cell) => new Spare(cell, gentle));
    this.spray = new Spray(gentle);
    this.mouth.addChild(art.open, art.shut);
    this.view.addChild(
      this.cabinet.view,
      this.mouth,
      this.tongue.view,
      ...this.balls.map((b) => b.view),
      this.spray.view,
      this.cabinet.slip,
    );
  }
  private jaw(p: TablePose) {
    const m = smile(p);
    const clamp = p.pot >= 0 || p.spill > 0.12;
    this.art.open.visible = !clamp;
    this.art.shut.visible = clamp;
    const gulp =
      smoothStep(0, 0.06, p.pot) * (1 - smoothStep(0.065, 0.24, p.pot));
    const width = Math.min(1, (1.2 * p.layout.sy) / p.layout.sx);
    const flex = p.motion * (gulp * 0.16 + 0.025 * Math.cos(11 * p.time));
    this.mouth.position.set(m.x, m.y);
    this.mouth.rotation = m.tilt;
    this.mouth.scale.set(width * m.size * (1 + flex), m.size * (1 - flex));
  }
  private play(p: TablePose) {
    for (const part of this.balls) part.view.visible = false;
    const b = ballPose(p);
    if (!b) return;
    this.balls[p.turn]?.place(p, b.x, b.y, b.angle, b.size, b.splat);
    if (p.turn !== 2 || p.spill < 0.29 || p.table.shots.length) return;
    // With all three lost, the audience discovers what stuck to the window.
    const slide = p.motion * smoothStep(0.3, 1.3, p.spill);
    this.balls[0]?.place(p, -64, 77 + slide * 44, -0.41, 1.48, true);
    if (p.spill >= 0.46)
      this.balls[1]?.place(p, 0, 124 + slide * 31, 0.18, 1.16, true);
  }
  draw(p: TablePose) {
    const { x, y, sx, sy } = p.layout;
    // Wheeled in from the wings. Afterwards the floor gives way.
    const gone = p.motion * (1 - p.fade);
    this.view.visible = true;
    this.view.position.set(
      x - sx * 221 * p.motion * (1 - p.enter),
      y + p.screen.h * 1.4 * gone * gone - sy * 40 * Math.sin(gone * Math.PI),
    );
    this.view.scale.set(sx, sy);
    this.view.rotation = -0.38 * gone;
    this.view.alpha = p.motion ? 1 : p.enter * p.fade;
    this.cabinet.draw(p);
    this.tongue.draw(p);
    this.jaw(p);
    this.play(p);
    this.spray.draw(p);
  }
}

/** All cues run from the recorded crash clock. Assemble only a booked
 * machine and retain no particle list, accumulating trails or RAF clock. */
export class PinballStage {
  readonly view = new ActLayer({ label: 'billiards' });
  private readonly art: Record<string, Texture>;
  private key?: Texture;
  private dental?: Machine;
  private fair?: Machine;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.reset();
  }
  private costume(gentle: boolean) {
    if (gentle) {
      if (!this.fair) {
        this.fair = new Machine(sports(), true);
        this.view.addChild(this.fair.view);
      }
      return this.fair;
    }
    if (this.dental && this.key === this.art.gob) return this.dental;
    this.dental?.view.destroy({ children: true });
    this.dental = undefined;
    const kit = dentist(this.art);
    if (kit) {
      this.key = this.art.gob;
      this.dental = new Machine(kit, false);
      this.view.addChild(this.dental.view);
    }
    return this.dental;
  }
  draw(
    screen: ArcadeShot,
    table: Pinball | undefined,
    time: number,
    reduced: boolean,
    gentle: boolean,
    inset?: Inset,
  ) {
    if (!table) return this.reset();
    const p = tablePose(screen, table, time, reduced, inset);
    if (!p) return this.reset();
    this.view.resume();
    const role = this.costume(gentle);
    if (!role) return this.reset();
    this.view.visible = true;
    const off = gentle ? this.dental : this.fair;
    if (off) off.view.visible = false;
    role.draw(p);
    return p.layout.x + 143 * p.layout.sx;
  }
  restoreGraphics() {
    this.dental?.cabinet.slip.unload();
    this.fair?.cabinet.slip.unload();
  }
  reset() {
    this.view.park();
    return 0;
  }
}
