import { Rectangle, type Texture, type Container } from 'pixi.js';
import type { GameState } from '../../game-state';
import { afterPerformance, performanceAt } from '../../special/repertory';
import { smoothStep } from '../../weather/clock';
import { Regions } from './regions';
import sheet from './surrender.json';

// A long stunt can hide the entire entrance. Give the actor a quick
// pop and a readable first pose before catching up to the dive. The
// velocity cap keeps flaps reversible, even halfway through this beat.
function entrance(s: GameState, guest: boolean) {
  const speed = (s.vy - 26) / 104;
  if (!guest || (s.contentVersion ?? 0) < 11) return speed;
  const t = afterPerformance(s);
  if (t === undefined || t < 0) return speed;
  const pop = 0.1 + 0.16 * smoothStep(0, 0.11, t);
  return Math.min(speed, pop + 0.74 * t + Math.max(0, t - 0.32));
}

/** The passenger nobody booked. A falling pony's own skeleton tries
 * to surrender, then dives back through the wound before impact. */
export class Surrender extends Regions {
  private readonly cavity = this.children[0];
  private readonly skeleton = this.children.slice(1);
  constructor(textures: Record<string, Texture>) {
    super(sheet);
    this.label = 'surrender';
    // The hatch belongs to the belly. A waving flag must never pull
    // the shot out or shift the moment of ground contact.
    this.boundsArea = new Rectangle(-15, -15, 30, 30);
    this.dress(textures);
    this.visible = false;
  }

  draw(
    s: GameState,
    gentle: boolean,
    reduced: boolean,
    rotation: number,
    head: Container,
    guest?: {
      peek?: readonly [number, number, boolean?];
      descent(view: Container, age: number): void;
    },
  ) {
    this.visible =
      !gentle &&
      !reduced &&
      (s.contentVersion ?? 0) >= 10 &&
      s.phase === 'flight' &&
      s.vy > 26 &&
      s.y < -34 &&
      !performanceAt(s);
    if (!this.visible) return;
    // Descent speed gives the entrance a reversible wind-up. Spending
    // a flap mid-dive sends the skeleton back into hiding immediately.
    const age = entrance(s, !!guest);
    this.pose.apply('burst', age);
    const wave = s.phaseTime % 0.52;
    this.pose.apply('whiteFlag', wave, smoothStep(0.18, 0.38, age), true);
    this.scale.set(smoothStep(34, 93, -s.y));
    this.rotation = -rotation;
    const peek = guest?.peek;
    if (peek?.[2]) {
      // Keep the snout and hat gags attached through nods and Long Neck.
      const [x, y] = peek;
      const c = Math.cos(head.rotation);
      const v = Math.sin(head.rotation);
      this.position.set(head.x + x * c - y * v, head.y + y * c + x * v);
    } else this.position.set(peek?.[0] ?? -16, peek?.[1] ?? 1);
    if (this.cavity) this.cavity.visible = !peek;
    for (const part of this.skeleton) part.visible = !guest;
    this.resolve();
    guest?.descent(this, age);
  }
}
