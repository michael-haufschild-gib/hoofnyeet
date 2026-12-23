import type { Container, Texture } from 'pixi.js';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { Players } from '../gear/players';
import { courier } from './courier';
import { ENTRANCE, flight } from './flight';
import { intercept } from './interceptors';
import { debris } from './pileup';

interface Frame {
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

/** A chase in the same plane as the rear stunt props. Acquire the first
 * sprite only once a modern, full-motion launch has cleared the spring. */
export class Sky {
  private readonly art: Record<string, Texture>;
  private players?: Players;

  constructor(art: Record<string, Texture>) {
    this.art = art;
  }

  draw(parent: Container, r: Frame, s: GameState, shot: ArcadeShot) {
    if (
      s.phase !== 'flight' ||
      s.wreck ||
      (s.contentVersion ?? 0) < 11 ||
      r.reduced ||
      s.phaseTime <= ENTRANCE
    ) {
      this.reset();
      return false;
    }
    const p = (this.players ??= new Players(this.art, true));
    if (!p.view.parent) {
      p.view.label = 'sky-disaster';
      parent.addChildAt(p.view, 0);
    }
    p.begin(r.budget.density, r.gentle);
    const f = flight(p, s, shot);
    p.view.alpha = smoothStep(ENTRANCE, ENTRANCE + 0.26, f.time);
    intercept(p, f);
    debris(p, f);
    courier(p, f);
    p.end();
    return true;
  }
  reset() {
    this.players?.view.removeFromParent();
  }
  dispose() {
    this.players?.dispose();
  }
}
