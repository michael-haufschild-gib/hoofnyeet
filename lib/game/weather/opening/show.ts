import { Container, type Texture } from 'pixi.js';
import { openingFade } from '../../acts/curtain';
import { isMatinee, type Matinee } from '../../acts/openings';
import type { GameState } from '../../game-state';
import { shrink, solid } from '../../effects/motion/exit';
import type { WeatherCamera } from '../framing';
import { PlayersOnAir, type OpeningEffect } from './actors';
import { kitchen } from './kitchen';
import { cabaret } from './cabaret';
import { midway } from './midway';
import { arcade } from './arcade';
import { matineeMesh } from './ink';
import { matineeCue, matineeFrame, type Cue } from './cue';

const stages = {
  ...kitchen,
  ...cabaret,
  ...midway,
  ...arcade,
} satisfies Record<Matinee, OpeningEffect>;

/** Prioritize only the current opening actors once live streaming starts. */
export function openingSheets(role?: string) {
  return isMatinee(role) ? (stages[role].sheets ?? []) : [];
}

/** Used by both the hidden warmup and the live scene, with identical
 * shader sources so the driver can reuse its linked program. */
export function openingMesh(id: Matinee) {
  return matineeMesh(id, stages[id].ink);
}

type Screen = ReturnType<typeof openingMesh>;

function expose(screen: Screen, q: Cue, clean: boolean, size: number) {
  if (!screen.shader) return;
  const { uAct, uGag } = screen.shader.resources.cue.uniforms;
  uAct[0] = q.t;
  uAct[1] = q.press;
  uAct[2] = q.hit;
  uAct[3] = q.open;
  uGag[0] = 1.18 / Math.max(1, size);
  uGag[1] = Number(q.missed);
  uGag[2] = Number(clean);
  uGag[3] = q.roll;
}

/** A single mesh between two pooled prop layers. Changing the bill keeps
 * the props and frees the outgoing quad, bindings and uniforms. Pixi owns
 * the linked program cache, shared with the course preparation pass. */
export class OpeningShow {
  readonly view = new Container({
    label: 'opening-stage',
    eventMode: 'none',
    visible: false,
  });
  private readonly players: PlayersOnAir;
  private mounted?: { id: Matinee; screen: Screen };
  constructor(art: Record<string, Texture>) {
    this.players = new PlayersOnAir(art);
    this.view.addChild(this.players.back.view, this.players.front.view);
  }
  meshFor(id: Matinee) {
    if (this.mounted?.id === id) return this.mounted.screen;
    this.release();
    const screen = openingMesh(id);
    screen.scale.set(320);
    this.view.addChildAt(screen, 1);
    this.mounted = { id, screen };
    return screen;
  }
  draw(r: WeatherCamera, s: GameState, now: number, id: Matinee) {
    const exit = openingFade(s);
    const q = exit < 1 && matineeCue(s, now, r.reduced);
    this.view.visible = !!q;
    if (!q) return;
    const frame = matineeFrame(r, q, r.budget.density);
    // Pull the whole set off its hook. The actors and shader share the
    // shrinking square, so even the last throw starts on the right hand.
    const tug = r.reduced ? 0 : exit;
    frame.x -= frame.size * 0.32 * tug;
    frame.y -= frame.size * tug * (0.58 * tug - 0.14);
    const shown = q.fade * (1 - exit);
    frame.size *= (1 - 0.68 * tug) * (r.reduced ? 1 : shrink(shown));
    this.view.alpha = r.reduced ? shown : solid(shown);
    this.view.rotation = -0.151 * q.droop - 0.43 * tug;
    this.view.scale.set(frame.size / 320);
    this.view.position.set(frame.x, frame.y);
    expose(this.meshFor(id), q, r.gentle, frame.size);
    this.players.begin(r, frame);
    stages[id].draw(this.players, q);
    this.players.end();
  }
  private release() {
    if (!this.mounted) return;
    const { screen } = this.mounted;
    screen.shader?.destroy();
    screen.geometry.destroy(true);
    screen.destroy();
    this.mounted = undefined;
  }
  dispose() {
    this.release();
    this.players.dispose();
    this.view.destroy();
  }
}
