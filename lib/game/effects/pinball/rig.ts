import { Container, Graphics } from 'pixi.js';
import { bankPosition, flightTime } from '../../catalogue/encores/pinball';
import { INK, inkTitle } from '../../crew/ink';
import { smoothStep } from '../../weather/clock';
import { lastBank, type TablePose } from './blocking';

const enamel = 0x139d9b;
const violet = 0x46244f;
const brass = 0xffbb35;
const line = { color: INK.plum, width: 6 };

/** Leave the middle open like a fairground game assembled in the sky. */
function rails() {
  const art = new Graphics();
  art
    .roundRect(-131, -20, 262, 250, 32)
    .fill({ color: violet, alpha: 0.49 })
    .stroke({ color: INK.plum, width: 22 })
    .roundRect(-131, -20, 262, 250, 32)
    .stroke({ color: enamel, width: 13 });
  art
    .roundRect(-122, -31, 244, 62, 27)
    .fill(brass)
    .stroke(line)
    .roundRect(-115, -24, 230, 43, 20)
    .fill(enamel)
    .roundRect(-112, 215, 224, 29, 15)
    .fill(brass)
    .stroke(line);
  for (const side of [-1, 1]) {
    const left = side * 129;
    art
      .roundRect(left - 12, 27, 24, 137, 12)
      .fill(brass)
      .stroke(line);
    for (let y = 43; y <= 150; y += 21) {
      art
        .circle(left, y, 6.5)
        .fill(INK.plum)
        .circle(left, y - 1, 5)
        .fill(y % 2 ? INK.cream : 0xff5263);
    }
    art
      .star(side * 83, -1, 5, 20, 10)
      .fill(INK.lemon)
      .stroke({ color: INK.plum, width: 4 })
      .circle(side * 88, 229, 6)
      .fill(INK.plum);
  }
  art
    .circle(0, 0, 65)
    .fill(INK.plum)
    .circle(0, 0, 62)
    .fill(brass)
    .circle(0, 0, 54)
    .fill(INK.plum);
  return art;
}

/** Rivet the flipper at the heel. Turn the entire assembly over for ball two. */
export class Paddle {
  readonly view = new Container({ label: 'flipper' });
  private readonly deck = new Container();
  private readonly gleam = new Graphics().star(0, 0, 4, 20, 6).fill(INK.cream);
  constructor(tongue: Container) {
    const stamps = new Graphics()
      .circle(-90, 0, 13)
      .fill(brass)
      .stroke(line)
      .circle(-90, -1, 5)
      .fill(INK.cream);
    for (const [x, r, c] of [
      [-48, 8, INK.lime],
      [8, 11, INK.blue],
      [64, 15, INK.lemon],
    ] as const) {
      stamps
        .star(x, 3, 5, r, r * 0.55)
        .fill(c)
        .stroke({ color: INK.plum, width: 3 });
    }
    this.gleam.position.set(75, -11);
    this.deck.x = 90;
    this.deck.addChild(tongue, stamps, this.gleam);
    this.view.addChild(this.deck);
  }
  draw(p: TablePose) {
    const snap =
      smoothStep(0, 0.061, p.age) * (1 - smoothStep(0.083, 0.24, p.age));
    const lift = p.motion * snap;
    this.view.scale.x = p.side;
    this.view.position.set(-90 * p.side, 192 - lift * 10);
    this.view.rotation = -p.side * lift * 0.41;
    this.gleam.visible = p.aiming?.banks === 2;
    this.gleam.rotation = p.motion * p.time * 4;
  }
}

function tint(banks: number) {
  return banks === 2 ? INK.lemon : banks === 1 ? INK.blue : INK.lime;
}

// The dashed line is also the ball's actual flight trail. Both use the
// judge's exact pocket, rail times and contact position.
class Lights {
  readonly view = new Container();
  private readonly dots = Array.from({ length: 12 }, () =>
    new Graphics()
      .circle(0, 0, 4.2)
      .fill(0xffffff)
      .stroke({ color: INK.plum, width: 1.4 }),
  );
  constructor() {
    this.view.addChild(...this.dots);
  }
  draw(p: TablePose) {
    const shot = p.aiming ?? p.shot;
    if (!shot || p.pot >= 0) {
      this.view.visible = false;
      return;
    }
    this.view.visible = true;
    const tip = p.age / flightTime(shot);
    const ink = tint(shot.banks);
    this.view.alpha = 0.86 + 0.07 * shot.banks;
    for (const [i, dot] of this.dots.entries()) {
      const phase = (i + 1) / 13;
      const u = p.aiming ? phase : tip - phase * 0.42;
      dot.visible = u >= 0;
      const q = bankPosition(shot, u);
      dot.position.set(q.x, q.y);
      dot.tint = ink;
      dot.scale.set(p.aiming ? 1 : 1.8 * (1 - phase));
    }
  }
}

/** Three real sockets under the flipper tally the pots in this performance. */
export class Cabinet {
  readonly view = new Container();
  readonly slip = inkTitle('', 43);
  private readonly aim = new Lights();
  private readonly bounce = new Graphics()
    .star(0, 0, 8, 35, 15)
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 4 });
  private readonly bulbs = Array.from({ length: 3 }, (_, i) => {
    const lamp = new Graphics()
      .circle(0, 0, 11)
      .fill(0xffffff)
      .stroke({ color: INK.plum, width: 4 });
    lamp.position.set((i - 1) * 41, 229);
    return lamp;
  });
  constructor() {
    this.view.addChild(rails(), ...this.bulbs, this.aim.view, this.bounce);
  }
  private sign(p: TablePose) {
    const { shot, aiming, pot } = p;
    const text = shot && pot >= 0 && pot < 0.48 ? '+' + shot.points : '';
    this.slip.visible = !!text || (!!aiming && !p.table.auto);
    if (!this.slip.visible) return;
    this.slip.text = text || 'FLIP!';
    this.slip.tint = text ? INK.lemon : INK.lime;
    this.slip.position.set(0, 90 - 32 * (p.layout.print - 1));
    const { print, sx, sy } = p.layout;
    this.slip.scale.set((print * sy) / sx, print);
  }
  draw(p: TablePose) {
    this.aim.draw(p);
    this.sign(p);
    const hit = lastBank(p);
    this.bounce.visible = !!hit;
    if (hit) {
      this.bounce.position.set(hit.x, hit.y);
      this.bounce.scale.set(1 - hit.age / 0.12);
    }
    for (const [i, bulb] of this.bulbs.entries()) {
      const shot = p.table.shots.find((s) => s.turn === i);
      bulb.tint = shot?.potted !== undefined ? tint(shot.banks) : violet;
    }
  }
}
