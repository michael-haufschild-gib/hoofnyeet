import type { Container, Filter, Renderer, Texture } from 'pixi.js';
import type { Playbill } from '../../acts/casting';
import type { GameState } from '../../game-state';
import type { Picture } from './picture';
import { prepareFilters } from '../shaders/prepare-pipelines';
import { Solar } from './solar';
import { Bath } from './bath';
import { Cinema } from './cinema';

interface Production {
  filter: Filter;
  view: Container;
  prepare?: (renderer: Renderer) => void;
  dispose?: () => void;
  draw: (r: Picture, s: GameState, now: number) => void;
}

type Name = Playbill['opening'] | Playbill['apex'] | Playbill['finale'];

function hire(
  role: Name,
  art: Record<string, Texture>,
): Production | undefined {
  if (role === 'solar') return new Solar(art);
  if (role === 'bubbles') return new Bath(art);
  if (role === 'cinema') return new Cinema(art);
  return;
}

/** Only schedule the productions on this bill. Old shows remain available
 * for a replay, including a level selected during another level's load. */
export class Projection {
  private readonly players = new Map<Name, Production>();
  private readonly warm = new Set<Production>();

  prepare(r: Picture, renderer: Renderer, bill?: Playbill) {
    if (!bill) return;
    for (const role of [bill.opening, bill.apex, bill.finale]) {
      const show = this.players.get(role) ?? hire(role, r.textures);
      if (!show || this.warm.has(show)) continue;
      if (!this.players.has(role)) {
        this.players.set(role, show);
        show.view.visible = false;
        r.scene.addChildAt(show.view, r.scene.getChildIndex(r.world));
        show.filter.enabled = false;
        r.scene.filters = [...(r.scene.filters ?? []), show.filter];
      }
      this.focus(renderer, show);
    }
  }

  private focus(renderer: Renderer, show: Production) {
    show.prepare?.(renderer);
    prepareFilters(renderer, [show.filter]);
    this.warm.add(show);
  }

  draw(r: Picture, s: GameState, now: number) {
    if (!this.players.size) return;
    this.reset();
    const { bill } = s;
    if (!bill || r.impactEffects.breach.filter.enabled) return;
    for (const role of [bill.opening, bill.apex, bill.finale]) {
      const show = this.players.get(role);
      if (!show) continue;
      show.draw(r, s, now);
      if (show.filter.enabled) {
        r.impactEffects.lens.filter.enabled = false;
        return;
      }
    }
  }

  restore(renderer: Renderer) {
    this.warm.clear();
    for (const show of this.players.values()) this.focus(renderer, show);
  }

  reset() {
    for (const show of this.players.values()) {
      show.view.visible = false;
      show.filter.enabled = false;
    }
  }

  dispose() {
    for (const show of this.players.values()) {
      show.dispose?.();
      show.filter.destroy();
    }
    this.players.clear();
    this.warm.clear();
  }
}
