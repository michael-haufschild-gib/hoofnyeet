import { Container, Mesh, type Renderer, type Texture } from 'pixi.js';
import type { BossCam } from '../../crew/boss/cam';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { broadcast, orbitBox } from './blocking';
import { Passengers, Spray } from './costume';
import { planet, appetite } from './orbit';
import { invasionAt } from './supper';
import { gulpCloud } from '../motion/fallout';
import { smoothStep } from '../../weather/clock';

interface Options {
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

function appetiser(s: GameState) {
  const w = s.wreck;
  if (!w || (s.contentVersion ?? 0) < 10) return 0;
  const u = gulpCloud(w.time);
  if (u <= 0 || u >= 1 || !w.carnage?.cues.some((c) => c.airmail)) return 0;
  return smoothStep(0.02, 0.38, u) * smoothStep(1, 0.81, u);
}

/**
 * Saturn's supper. This guest arrives only on a booked invasion. The portal
 * and mouth share one shader. The other actors share the next sprite batch.
 * Neither layer can paint over the playable rig or its controls.
 */
export class Invasion {
  readonly view = new Container({ label: 'planetary-supper', visible: false });
  private readonly face: ReturnType<typeof planet>;
  private readonly guests: Passengers;
  private readonly spray = new Spray();
  private prepared = false;
  private proof?: typeof this.face.view;

  constructor(art: Record<string, Texture>) {
    if (!art.saturn || !art.bloomers)
      throw new Error('Missing planetary wardrobe.');
    this.guests = new Passengers(art);
    this.face = planet(art.saturn);
    this.view.addChild(this.face.view, ...this.spray.drops);
    for (const { sprite } of this.guests.cast) this.view.addChild(sprite);
    this.view.addChild(this.guests.shorts);
  }

  prepare(renderer: Renderer, scene: Container, world: Container) {
    if (this.prepared) return;
    if (!this.view.parent)
      scene.addChildAt(this.view, scene.getChildIndex(world));
    prepareMesh(renderer, this.face.view);
    const { geometry, shader } = this.face.view;
    this.proof = new Mesh({ geometry, shader });
    this.proof.position.set(-16, -16);
    this.proof.scale.set(6);
    this.prepared = true;
  }

  // Some drivers specialize for the actual canvas. Submit the clipped patch
  // with the first real frame, never from an asynchronous level load: even a
  // clipped draw can invalidate the last picture on a nonpreserved canvas.
  firstPaint(bill: GameState['bill']) {
    if (!this.proof) return;
    if (this.proof.parent) {
      this.proof.destroy();
      this.proof = undefined;
    } else if (bill?.finale === 'invasion') {
      this.view.parent?.addChildAt(this.proof, 0);
    }
  }

  draw(shot: ArcadeShot, s: GameState, options: Options, boss: BossCam) {
    const p = invasionAt(s.bill, s.wreck, options.reduced);
    if (!p || shot.cutaway !== undefined) return this.reset();
    const seat = orbitBox(shot, broadcast(boss));
    if (!seat) return this.reset();
    const { gentle, budget } = options;
    const slurp = p.motion * appetiser(s);
    p.open = Math.max(slurp, p.open);
    p.squash -= 0.092 * slurp;
    const size = p.scale * seat.size;
    this.view.visible = true;
    this.view.alpha = p.alpha;
    this.view.position.set(seat.x, seat.y);
    this.view.scale.set(size);
    this.view.rotation = p.rotation;
    const meal = this.guests.draw(p, gentle);
    this.spray.draw(p, gentle, budget.density);
    appetite(this.face, p, meal, size, gentle, budget.density);
  }

  restoreGraphics() {
    this.proof?.destroy();
    this.proof = undefined;
    this.prepared = false;
  }

  reset() {
    this.view.visible = false;
  }

  dispose() {
    this.proof?.destroy();
    this.face.view.shader?.destroy();
    this.face.view.geometry.destroy(true);
    this.view.destroy({ children: true });
  }
}
