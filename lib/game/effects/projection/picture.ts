import type { Container, Filter, Texture } from 'pixi.js';
import type { GameState } from '../../game-state';
import type { ImpactShot } from '../impact-caption';

/** Roll the opening act from the gallop through the first few seconds
 * of flight. No projector is running in the countdown or the wreck. */
export function projecting(phase: GameState['phase']) {
  return (
    phase === 'runup' ||
    phase === 'approach' ||
    phase === 'compression' ||
    phase === 'flight'
  );
}

/** The live and offscreen export renderers use the same projection. */
export interface Picture extends ImpactShot {
  scene: Container;
  textures: Record<string, Texture>;
  budget: { density: number };
  reduced: boolean;
  gentle: boolean;
  impactEffects: { lens: { filter: Filter }; breach: { filter: Filter } };
}
