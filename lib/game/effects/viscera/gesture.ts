import type { Sprite, Texture } from 'pixi.js';
import { Regions } from '../../art/spine/regions';
import { smoothStep } from '../../weather/clock';
import sheet from './gesture.json';

function glove(age: number, punch: boolean) {
  if (age < 0.24) return 'reach';
  if (age < 0.319) return 'default';
  if (age < 0.49) return punch ? 'punch' : 'agree';
  return age < 0.512 ? 'default' : 'salute';
}

/** A palm slaps the glass. The organ offers a thumbs up, thinks better
 * of it and changes fingers. Keep both bony elbows on the sliding chunk. */
export class Gesture extends Regions {
  constructor() {
    super(sheet);
    this.label = 'last-word';
  }

  hang(
    art: Record<string, Texture>,
    chunk: Sprite,
    age: number,
    side: number,
    size: number,
    punch: boolean,
  ) {
    this.visible = age > 0.08 && chunk.visible;
    if (!this.visible) return;
    this.dress(art, glove(age, punch));
    this.pose.apply('stick', age);
    this.resolve();
    const grip = smoothStep(0.08, 0.131, age);
    const scale = size / 182;
    this.position.copyFrom(chunk.position);
    this.scale.set(-side * scale * grip, scale * grip);
  }
}
