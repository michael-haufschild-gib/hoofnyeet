import { Container, Sprite, Texture } from 'pixi.js';
import { fitArt } from '../../art/geometry';
import { touchesView, type WorldView } from '../../art/visibility';
import {
  bossPart,
  BOSS_BOX,
  firstWave,
} from '../../catalogue/encores/first-wave';
import { bossPose } from '../../catalogue/machinery';
import { portraits } from '../../crew/boss/portrait';
import { RETRACT, type WaitingWave } from '../../data/landing-plan';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { partTexture, type DebrisArt } from './debris';

type WaitingStage = WorldView & DebrisArt & { reduced: boolean };

type Plan = ReturnType<typeof firstWave>[number];
type Piece = Plan & { boss?: boolean };

function measure(s: GameState, disaster: number) {
  const props: Piece[] = firstWave(
    s.world,
    disaster,
    s.equipment.includes('sheepish'),
  );
  if (s.boss)
    props.push({
      part: bossPart(s.world),
      boss: true,
      ...BOSS_BOX,
      x: 0,
      y: 0,
      dx: 0,
    });
  for (const p of props) Object.assign(p, fitArt(p.part, p.w, p.h));
  return props;
}

// A last-second change can leave only a few ticks for the new trap.
// Let its entire footprint be visible before the first contact.
function reveal(w: WaitingWave, time: number, index: number) {
  const span = Math.min(0.23, (w.due - w.raised) * 0.74);
  const beat = span * Math.min(0.39, index * 0.028);
  return smoothStep(beat, span, time - w.raised);
}

function costume(r: WaitingStage, s: GameState, p: Piece) {
  const rival = p.boss && s.bill?.boot ? portraits(s.world)[0] : undefined;
  const key = rival && r.textures[rival] ? rival : undefined;
  return partTexture(r, p.part, key);
}

/** An advance look at the actual pile-up. Its ground coordinates
 * stay fixed through a fall, a camera cut, or a rewind. */
export class WaitingProps extends Container {
  private pool: Sprite[] = [];
  private count = 0;
  private plans = new WeakMap<WaitingWave, Piece[]>();

  draw(r: WaitingStage, s: GameState) {
    const wave = s.phase === 'flight' && s.landingWave;
    if (!wave && !this.count) return;
    const previous = this.count;
    this.count = 0;
    if (wave && wave.missed) {
      const leave = smoothStep(0, RETRACT, s.phaseTime - wave.dropped);
      this.arrange(r, s, wave.missed, 1 - leave);
    }
    if (wave && wave.next) this.arrange(r, s, wave.next, 1);
    this.visible = this.count > 0;
    for (let i = this.count; i < previous; i++) {
      const p = this.pool[i];
      if (!p) continue;
      p.visible = false;
      p.texture = Texture.EMPTY;
    }
  }

  private arrange(
    r: WaitingStage,
    s: GameState,
    wave: WaitingWave,
    remaining: number,
  ) {
    let plans = this.plans.get(wave);
    if (!plans) {
      plans = measure(s, wave.disaster);
      this.plans.set(wave, plans);
    }
    const age = s.phaseTime - wave.due;
    for (const [index, p] of plans.entries()) {
      const lift = remaining * reveal(wave, s.phaseTime, index);
      if (!lift) continue;
      const at = p.boss ? bossPose(s.world, age, p) : p;
      const x = wave.x + at.x + p.dx * age;
      if (!touchesView(r, x, at.y, p.w / 2, p.h / 2)) continue;
      this.stand(r, s, p, x, at.y, lift);
    }
  }

  private stand(
    r: WaitingStage,
    s: GameState,
    p: Piece,
    x: number,
    y: number,
    lift: number,
  ) {
    const spot = this.count++;
    const sprite = (this.pool[spot] ??= this.addChild(new Sprite()));
    const h = r.reduced ? 1 : lift;
    const art = costume(r, s, p);
    sprite.visible = true;
    sprite.texture = art;
    sprite.anchor.set(0.5);
    sprite.position.set(x, y * h);
    sprite.scale.set(p.w / art.width, (p.h * h) / art.height);
    sprite.alpha = r.reduced ? lift : Math.min(1, lift * 3);
  }
}
