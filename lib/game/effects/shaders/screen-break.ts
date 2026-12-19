import { Color, Texture, type Renderer } from 'pixi.js';
import { WORLDS } from '../../content';
import { room } from '../../renderer/visitors';
import type { GameState } from '../../game-state';
import { bossPortrait } from '../../crew/boss/portrait';
import type { ImpactShot } from '../impact-caption';
import { rupturePose, WALL_SHUT } from '../motion/rupture';
import { DETONATION } from './rupture';
import { FILTER_VERTEX } from './filter-vertex';
import { FIRE_HASH } from './fire-noise';
import { prepareFilters } from './prepare-pipelines';
import { proceduralProgram, SceneFilter } from './procedural-program';

type Blast = { age: number; x: number; y: number };

const inks = new Map(
  WORLDS.map(({ id, color }) => [id, new Color(color).toRgbArray()]),
);

function visitor(s: GameState, gentle: boolean) {
  const rival =
    s.bill?.boot &&
    s.wreck &&
    bossPortrait(s.world, s.wreck, gentle, s.contentVersion);
  return rival || room(s.bill);
}

// Kick the poster itself on each real blow. No second pass or sim clock.
function recoil(s: GameState) {
  const wreck = s.wreck;
  if (!wreck?.bossHit) return 0;
  const age = wreck.time - wreck.bossHit.at;
  if (age < 0 || age >= 0.48) return 0;
  return Math.cos(age * 27) * Math.exp(-age * 8);
}

/** Burn through the actual picture to a tiny occupied room behind the
 * screen. Only the selected lodger is loaded, only for a booked blast. */
export class ScreenBreak {
  readonly filter = new SceneFilter({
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
        uPaper: {
          value: new Float32Array([1, 0.59, 0.2, 0]),
          type: 'vec4<f32>',
        },
        uCell: { value: new Float32Array([0, 1, 0, 0]), type: 'vec4<f32>' },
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
    return frame > 0.13 && frame < WALL_SHUT;
  }

  prepare(renderer: Renderer, force: boolean) {
    if (!this.art['nuclear-cloud'] || (this.prepared && !force)) return;
    prepareFilters(renderer, [this.filter]);
    this.prepared = true;
  }

  private place(shot: ImpactShot, s: GameState, neighbour: Texture) {
    const { bill } = s;
    const { frame, source } = neighbour;
    const controls = this.filter.resources.delivery.uniforms;
    const kick = bill?.boot ? recoil(s) : 0;
    const wide = shot.w > shot.h;
    const offset = bill?.boot ? (wide ? -0.228 : -0.14) : 0;
    const ink = bill?.boot && inks.get(s.world);
    if (ink) {
      controls.uPaper.set(ink);
      controls.uPaper[3] = wide
        ? -0.016
        : -Math.min(0.143, Math.max(0, (shot.h / shot.w - 1.06) * 0.27));
    }
    controls.uCell.set([
      frame.x / source.width,
      frame.width / source.width,
      kick,
      offset,
    ]);
  }

  draw(
    shot: ImpactShot | undefined,
    s: GameState,
    blast: Blast | undefined,
    still: boolean,
    gentle: boolean,
    density: number,
  ) {
    this.filter.enabled = false;
    if (!blast || !shot) return;
    const pose = rupturePose(shot, blast, still);
    if (!pose) return;
    const neighbour = this.art[visitor(s, gentle)];
    if (!neighbour) return;
    this.filter.resources.uVisitor = neighbour.source;
    const controls = this.filter.resources.delivery.uniforms;
    const { bill } = s;
    this.place(shot, s, neighbour);
    const color = Number(bill?.apex === 'rally' || bill?.apex === 'cannon');
    controls.uBlast.set([pose.x, pose.y, pose.age, color * 2.7]);
    controls.uGuest.set([pose.size, pose.bounce, pose.turn, color]);
    controls.uScale = density;
    controls.uMint = Number(gentle);
    this.filter.resolution = density < 1 ? 1 : 'inherit';
    this.filter.enabled = true;
  }
}
