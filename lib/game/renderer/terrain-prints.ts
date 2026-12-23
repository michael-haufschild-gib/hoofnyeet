import type { Texture } from 'pixi.js';
import type { WorldId } from '../content';

// Keep three full-density strips or twelve standard-density strips.
// A 1024 × 360 RGBA strip at 2× takes almost six megabytes.
const GROUND_PIXELS = 3 * 2048 * 720;
function pixels(texture: Texture) {
  return texture.source.pixelWidth * texture.source.pixelHeight;
}

/** Per-context ground prints. The vector seed is stable. Remember the
 * original density too, so a cold revisit after an adaptive resize can
 * reproduce precisely the same antialiased pixels. */
export class TerrainPrints extends Map<WorldId, Texture> {
  private readonly density = new Map<WorldId, number>();
  private readonly painted = new Set<WorldId>();

  resolution(id: WorldId) {
    return this.density.get(id);
  }

  /** The painting under the road can arrive after the first print. */
  current(id: WorldId, art?: Texture) {
    const print = this.get(id);
    if (!print || !art || this.painted.has(id)) return print;
    this.density.set(id, print.source.resolution);
    this.delete(id);
    print.destroy(true);
    return undefined;
  }

  keep(id: WorldId, print: Texture, art?: Texture) {
    this.set(id, print);
    if (art) this.painted.add(id);
    else this.painted.delete(id);
  }

  isPainted(id: WorldId) {
    return this.painted.has(id);
  }

  /** Reclaim the oldest prints while the next course loads. Protect the
   * displayed picture even if the new course is cancelled or replaced. */
  retain(id: WorldId, displayed: WorldId) {
    const next = this.get(id);
    if (!next) return;
    this.delete(id);
    this.set(id, next);
    let count = 0;
    for (const texture of this.values()) count += pixels(texture);
    for (const [world, texture] of this) {
      if (count <= GROUND_PIXELS) break;
      if (world === id || world === displayed) continue;
      count -= pixels(texture);
      this.density.set(world, texture.source.resolution);
      this.delete(world);
      texture.destroy(true);
    }
  }

  /** A graphics reset discards every GPU print. Preserve the density of
   * the original scene, even after the display has adapted to fewer pixels. */
  reset() {
    for (const [world, texture] of this) {
      this.density.set(world, texture.source.resolution);
      texture.destroy(true);
    }
    this.clear();
  }

  dispose() {
    this.reset();
    this.density.clear();
  }
}
