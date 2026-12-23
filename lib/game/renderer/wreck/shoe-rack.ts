import type { Renderer, Texture } from 'pixi.js';
import { isWildFoot, type WildFoot } from '../../catalogue/shoes/footwear';
import { frameAtlas } from '../atlas';
import { framesFor } from '../visitors';

const cameo = (id: WildFoot) => '/arcade/stomp-' + id + '.webp';

type FootLoad =
  | { status: 'local' | 'retired' | 'lost' }
  | { status: 'ready'; id: WildFoot }
  | { status: 'failed'; id: WildFoot; error: unknown };

interface ShoeStage {
  disposed: boolean;
  textures: Record<string, Texture>;
  artwork: {
    load(path: string): Promise<Texture>;
    archive(path: string): void;
  };
  app: { renderer: Renderer };
  uploads: {
    warm(queue: Renderer['prepare'], art: readonly Texture[]): Promise<void>;
  };
}

function graphicsLost(stage: ShoeStage) {
  const { renderer } = stage.app;
  return 'gl' in renderer && renderer.gl.isContextLost();
}

/** One optional print per arena. Do not retire an image until its last
 * queued upload has drained, including after a quick Back and retry. */
export class ShoeRack {
  private current?: {
    id: WildFoot;
    ready: Promise<FootLoad>;
    context: ShoeStage['uploads'];
  };
  private generation = 0;

  book(stage: ShoeStage, candidate?: WildFoot): Promise<FootLoad> {
    const id = isWildFoot(candidate) ? candidate : undefined;
    const prior = this.current;
    if (stage.disposed) return Promise.resolve({ status: 'retired' });
    if (
      prior &&
      prior.id === id &&
      prior.context === stage.uploads &&
      !graphicsLost(stage)
    )
      return prior.ready;
    this.retire(stage);
    if (!id) return Promise.resolve({ status: 'local' });
    if (graphicsLost(stage)) return Promise.resolve({ status: 'lost' });
    const ready = this.warm(stage, id);
    this.current = { id, ready, context: stage.uploads };
    void ready.then((result) => {
      if (result.status !== 'ready' && this.current?.ready === ready) {
        this.current = undefined;
        stage.artwork.archive(cameo(id));
      }
    });
    return ready;
  }

  private retire(stage: ShoeStage) {
    const prior = this.current;
    if (!prior) return;
    this.generation++;
    this.current = undefined;
    void prior.ready.then(() => {
      if (this.current?.id !== prior.id) stage.artwork.archive(cameo(prior.id));
    });
  }

  private async warm(stage: ShoeStage, id: WildFoot): Promise<FootLoad> {
    const context = stage.uploads;
    const ticket = this.generation;
    const stale = () => stage.disposed || this.generation !== ticket;
    const lost = () => context !== stage.uploads || graphicsLost(stage);
    try {
      const image = await stage.artwork.load(cameo(id));
      if (stale()) return { status: 'retired' };
      if (lost()) return { status: 'lost' };
      await context.warm(stage.app.renderer.prepare, [image]);
      if (stale()) return { status: 'retired' };
      if (lost()) return { status: 'lost' };
      if (!stage.textures['stomp-' + id])
        frameAtlas(stage.textures, framesFor(`stomp-${id}`), image);
      return { status: 'ready', id };
    } catch (error) {
      if (stale()) return { status: 'retired' };
      // Preserve the failed picture name and reason, and keep the
      // guaranteed home shoe instead of aborting a playable course.
      return { status: 'failed', id, error };
    }
  }
}
