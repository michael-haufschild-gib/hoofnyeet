import { ExtensionType, type SchedulerSystem } from 'pixi.js';

/** Check Pixi 8.16's two garbage collection deadlines before each render.
 * Callbacks get elapsed milliseconds. A paused picture requests no frames,
 * and concurrent Prepare uploads keep the shared ticker. */
export class RenderScheduler implements Pick<
  SchedulerSystem,
  'repeat' | 'cancel' | 'destroy'
> {
  static extension = {
    type: [ExtensionType.WebGLSystem, ExtensionType.WebGPUSystem],
    name: 'scheduler',
    priority: 0,
  };
  private readonly tasks = new Map<number, (now: number) => void>();
  private sequence = 0;
  private offset = 0;

  repeat(callback: (elapsed: number) => void, duration: number, spread = true) {
    const id = ++this.sequence;
    if (spread) this.offset += 1000;
    const interval = duration + (spread ? this.offset : 0);
    const start = performance.now();
    let next = start + interval;
    this.tasks.set(id, (now) => {
      if (now < next) return;
      next = now + interval;
      callback(now - start);
    });
    return id;
  }
  cancel(id: number) {
    this.tasks.delete(id);
  }
  prerender() {
    const now = performance.now();
    for (const check of this.tasks.values()) check(now);
  }
  destroy() {
    this.tasks.clear();
  }
}
