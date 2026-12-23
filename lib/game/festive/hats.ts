import { Container, Sprite, type Texture } from 'pixi.js';
import { isFestive } from './season';

/** Crown of each spectator: x, y and hat width in shares of the drawing.
 * The tip of the hat falls to the left, a negative width turns it round. */
const CROWNS: Partial<Record<string, readonly [number, number, number]>> = {
  cowFan: [0.38, 0.17, 0.42],
  clerkFan: [0.36, 0.23, 0.42],
  guardFan: [0.46, 0.13, 0.44],
  gummyFan: [0.42, 0.29, 0.42],
  mouseFan: [0.4, 0.15, 0.5],
  sealFan: [0.32, 0.34, 0.32],
  goose: [0.43, 0.07, -0.52],
  sheep: [0.6, 0.1, 0.44],
  ghost: [0.6, 0.17, 0.56],
  skeleton: [0.74, 0.09, 0.32],
  officeGoose: [0.52, 0.07, 0.4],
  donut: [0.5, 0.07, 0.46],
};

type Seat = Pick<Container, 'x' | 'y' | 'rotation' | 'scale' | 'visible'>;

/** One Santa hat for every spectator who agreed to wear it. */
export class HatRack extends Container {
  private readonly hats: Sprite[] = [];
  private worn = 0;

  constructor() {
    super({ label: 'crowd-hats' });
  }

  begin() {
    this.worn = 0;
  }

  /** Seats are one unit tall and stand on their own origin. */
  fit(seat: Seat, name: string, art: Readonly<Record<string, Texture>>) {
    const crown = CROWNS[name];
    const hat = art['mayhem-santa-hat'];
    if (!crown || !hat || !seat.visible || !isFestive()) return;
    let sprite = this.hats[this.worn];
    if (!sprite) {
      sprite = this.addChild(new Sprite({ anchor: { x: 0.63, y: 0.84 } }));
      this.hats.push(sprite);
    }
    this.worn++;
    const [across, down, width] = crown;
    const x = (across - 0.5) * seat.scale.x;
    const y = (down - 1) * seat.scale.y;
    const cos = Math.cos(seat.rotation);
    const sin = Math.sin(seat.rotation);
    sprite.texture = hat;
    sprite.visible = true;
    sprite.position.set(seat.x + x * cos - y * sin, seat.y + x * sin + y * cos);
    const scale = (width * seat.scale.x) / hat.width;
    sprite.scale.set(scale, Math.abs(scale));
    sprite.rotation = seat.rotation + 0.1 * Math.sign(width);
  }

  end() {
    for (const hat of this.hats.slice(this.worn)) hat.visible = false;
  }
}
