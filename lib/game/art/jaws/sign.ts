import { Container, Graphics, Text, type Sprite } from 'pixi.js';
import { MOUTHS, billedMouth } from '../../acts/mouths';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';

const INK = 0x45132b;
const GOLD = 0xffbe43;
const CREAM = 0xfffacb;

function lettering(label: string, text: string) {
  return new Text({
    label,
    text,
    anchor: 0.5,
    resolution: 2,
    style: { fontFamily: 'Lilita One', fontSize: 21, fill: CREAM },
  });
}

/** A pair of brass stanchions screwed into the gum. */
function mount() {
  const iron = new Graphics();
  for (const side of [-1, 1]) {
    const x = 51 * side;
    iron.roundRect(x - 5, 0, 10, 38, 2).fill(INK);
    iron.rect(x - 2, 0, 4, 35).fill(GOLD);
    iron.rect(x - 2, 0, 1.7, 35).fill(CREAM);
  }
  return iron;
}

function enamel() {
  const g = new Graphics()
    .roundRect(-86, -15, 172, 35, 9)
    .fill(INK)
    .roundRect(-86, -17, 172, 34, 9)
    .fill(GOLD)
    .stroke({ color: INK, width: 3 })
    .roundRect(-82, -14, 164, 27, 6)
    .fill(0x79243c)
    .stroke({ color: CREAM, width: 1.8 });
  for (const x of [-74, 74]) {
    g.circle(x, 0, 4).fill(GOLD).stroke({ color: INK, width: 2 });
    g.circle(x - 1, -1, 1.6).fill(CREAM);
  }
  return g;
}

/** The plaque folds flush as the pony leaves the green, so the horse's
 * head never flies through the lettering. The reverse serves the next patient. */
export class JawSign {
  readonly view = new Container({ label: 'dental-sign' });
  private readonly plaque = new Container();
  private readonly front = lettering('promise', MOUTHS.dentures.sign);
  private readonly back = lettering('apology', MOUTHS.dentures.miss);
  constructor() {
    this.plaque.addChild(enamel(), this.front, this.back);
    this.view.addChild(mount(), this.plaque);
  }

  /** `roof` is the height of the head it stands on. */
  draw(s: GameState, upper: Sprite, reduced: boolean, roof = 45) {
    const miss = s.failed && s.phase === 'landing';
    const t = s.phaseTime;
    const tilt = miss ? smoothStep(0.24, 0.51, t) : this.opening(s, reduced);
    this.view.visible = tilt > 0.01;
    if (!this.view.visible) return;
    const { sign, miss: complaint } = billedMouth(s.bill);
    this.front.text = sign;
    this.back.text = complaint;
    this.front.scale.set(sign.length > 11 ? 0.86 : 1);
    this.front.visible = !miss;
    this.back.visible = miss;
    const wobble = reduced ? 0 : upper.rotation;
    this.view.position.set(
      upper.x + wobble * 70,
      upper.y + 6 - roof - 31 * tilt,
    );
    this.view.rotation = wobble;
    this.plaque.scale.y = tilt;
    this.plaque.rotation =
      !reduced && miss
        ? 0.11 +
          Math.sin((t - 0.51) * 18) * 0.16 * (1 - smoothStep(0.51, 1.02, t))
        : 0;
  }

  private opening(s: GameState, reduced: boolean) {
    if (s.phase === 'runup' || s.phase === 'countdown') return 1;
    if (reduced || s.phase !== 'approach') return 0;
    return 1 - smoothStep(0, 0.15, s.phaseTime);
  }

  restoreGraphics() {
    this.front.unload();
    this.back.unload();
  }
}
