import { Filter, Texture, type Renderer } from 'pixi.js';
import { room } from '../../renderer/visitors';
import type { Playbill } from '../../acts/casting';
import type { ImpactShot } from '../impact-caption';
import { rupturePose } from '../motion/rupture';
import { DETONATION } from './rupture';
import { FILTER_VERTEX } from './filter-vertex';
import { FIRE_HASH } from './fire-noise';
import { prepareFilters } from './prepare-pipelines';
import { proceduralProgram } from './procedural-program';

type Blast = { age: number; x: number; y: number };

/** Burn through the actual picture to a tiny occupied room behind the
 * screen. Only the selected lodger is loaded, only for a booked blast. */
export class ScreenBreak {
  readonly filter = Filter.from({
    gl: proceduralProgram(FILTER_VERTEX, DETONATION, FIRE_HASH),
    resolution: 'inherit',
    padding: 0,
    resources: {
      uVisitor: Texture.WHITE.source,
      delivery: {
        uBlast: {
          value: new Float32Array([0.5, 0.5, 0.3, 0]),
          type: 'vec4<f32>',
        },
        uGuest: { value: new Float32Array([0.7, 0, 0, 0]), type: 'vec4<f32>' },
        uScale: { value: 1, type: 'f32' },
        uMint: { value: 0, type: 'f32' },
      },
    },
  });
  private prepared = false;
  private readonly art: Record<string, Texture>;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.filter.enabled = false;
  }

  /** The opening covers the tracking marker and the acting company. */
  get cutaway() {
    return this.filter.enabled
      ? this.filter.resources.delivery.uniforms.uBlast[2]
      : undefined;
  }

  get open() {
    const frame = this.cutaway ?? 0;
    return frame > 0.13 && frame < 1.21;
  }

  prepare(renderer: Renderer, force: boolean) {
    if (!this.art['nuclear-cloud'] || (this.prepared && !force)) return;
    prepareFilters(renderer, [this.filter]);
    this.prepared = true;
  }

  draw(
    shot: ImpactShot | undefined,
    bill: Playbill | undefined,
    blast: Blast | undefined,
    still: boolean,
    gentle: boolean,
    density: number,
  ) {
    this.filter.enabled = false;
    if (!blast || !shot) return;
    const pose = rupturePose(shot, blast, still);
    if (!pose) return;
    const neighbour = this.art[room(bill)];
    if (!neighbour) return;
    this.filter.resources.uVisitor = neighbour.source;
    const controls = this.filter.resources.delivery.uniforms;
    const color = Number(bill?.apex === 'rally' || bill?.apex === 'cannon');
    controls.uBlast.set([pose.x, pose.y, pose.age, color * 2.7]);
    controls.uGuest.set([pose.size, pose.bounce, pose.turn, color]);
    controls.uScale = density;
    controls.uMint = Number(gentle);
    this.filter.resolution = density < 1 ? 1 : 'inherit';
    this.filter.enabled = true;
  }
}
