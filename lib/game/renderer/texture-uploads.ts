import 'pixi.js/prepare';
import 'pixi.js/filters';
import {
  type BatcherPipe,
  colorBitGl,
  compileHighShaderGl,
  ExtensionType,
  extensions,
  fragmentGlTemplate,
  generateTextureBatchBitGl,
  type Geometry,
  getBatchSamplersUniformGroup,
  GlBatchAdaptor,
  globalUniformsBitGl,
  GlProgram,
  nextPow2,
  type PrepareSystem,
  type Renderer,
  roundPixelsBitGl,
  Shader,
  Texture,
  type TextureSource,
  vertexGlTemplate,
  type WebGLRenderer,
} from 'pixi.js';
import { RenderScheduler } from '../session/render-scheduler';
import { loadStep } from '../load-step';
import { uploadedPictures } from './asset-loading';
import { detachTarget } from '../effects/shaders/texture-print';

// Pixi emits one sampler branch per slot for every sprite and vector batch.
// Our atlas sheets group related actors. Eight sources per draw avoid compiling
// 32 branches on drivers with many texture units, including after restoration.
class CourseSamplers {
  static extension = {
    type: ExtensionType.WebGLSystem,
    name: 'courseSamplers',
    priority: -10,
  };

  private readonly renderer: WebGLRenderer;
  private readonly borrowed = new Map<
    TextureSource,
    (source: TextureSource) => void
  >();
  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    renderer.renderTarget.onRenderTargetChange.add(this);
    renderer.on('resize', this.trimFilters);
    // Pixi 8.16 clears a hash slot *before* emitting unload. Its GL texture
    // handler then sees an empty slot, skipping deleteTexture and leaving
    // four subscriptions on the image. Run the same idle check first on
    // a snapshot while Pixi's original GL table is still intact.
    renderer.gc.addResourceHash(this, 'pictures', 'resource', -1);
  }

  get pictures() {
    return uploadedPictures(this.renderer.uid);
  }

  contextChange() {
    const { limits } = this.renderer;
    limits.maxBatchableTextures = Math.min(limits.maxBatchableTextures, 8);
  }

  // Pixi 8.16 appends a one-shot destroy callback when it first binds a
  // surface to this renderer. Pooled filter targets live across exports.
  // Their callbacks would keep each retired renderer and its canvas alive.
  onRenderTargetChange() {
    const { renderSurface } = this.renderer.renderTarget;
    if (
      !(renderSurface instanceof Texture) ||
      !renderSurface.label?.startsWith('texturePool_') ||
      this.borrowed.has(renderSurface.source)
    )
      return;
    const { source } = renderSurface;
    const release = source.listeners('destroy').pop();
    if (release) this.borrowed.set(source, release);
  }

  // Pixi's filter pool keeps power-of-two targets forever, even after
  // rotating the phone or reducing the drawing buffer. A 1024 × 2048 lens
  // costs 8 MiB. Keep the small probes and any size still useful here.
  private trimFilters = () => {
    const { gl, canvas, uid } = this.renderer;
    if (gl.isContextLost()) return;
    const width = Math.max(512, nextPow2(canvas.width));
    const height = Math.max(512, nextPow2(canvas.height));
    for (const [source, release] of this.borrowed) {
      if (source.pixelWidth <= width && source.pixelHeight <= height) continue;
      // An idle pool entry can still have another renderer's framebuffer.
      if (
        !source._gpuData[uid] ||
        Object.values(source._gpuData).filter(Boolean).length !== 1
      )
        continue;
      // Unloading the texture alone leaves a framebuffer attached to its
      // obsolete pixels. Run Pixi's own detach callback once, then release
      // the GL texture. The pooled handle can bind fresh storage on return.
      this.borrowed.delete(source);
      detachTarget(source, release);
      source.unload();
    }
  };

  destroy() {
    this.renderer.off('resize', this.trimFilters);
    this.renderer.renderTarget.onRenderTargetChange.remove(this);
    // The live stage can still be using the same pool. Release only our
    // callbacks. Pixi destroys our framebuffers and targets separately.
    for (const [source, release] of this.borrowed)
      source.off('destroy', release, source, true);
    this.borrowed.clear();
  }
}

// With only smooth varyings, Firefox on Apple silicon can sample triangle
// edges differently on identical draws. Mark the constant texture index
// flat as in Pixi's WebGPU path. UVs and colours still interpolate, and
// the original batches and mip filters stay intact.
const batchShaders = new Map<number, Shader>();

function flatBatch(count: number) {
  const existing = batchShaders.get(count);
  if (existing) return existing;
  const { vertex, fragment } = compileHighShaderGl({
    template: { vertex: vertexGlTemplate, fragment: fragmentGlTemplate },
    bits: [
      globalUniformsBitGl,
      colorBitGl,
      generateTextureBatchBitGl(count),
      roundPixelsBitGl,
    ],
  });
  const header = '#version 300 es\n';
  const glProgram = GlProgram.from({
    name: 'batch',
    vertex:
      header +
      vertex.replace('out float vTextureId', 'flat out float vTextureId'),
    fragment:
      header +
      fragment.replace('in float vTextureId', 'flat in float vTextureId'),
  });
  const batch = new Shader({
    glProgram,
    resources: { batchSamplers: getBatchSamplersUniformGroup(count) },
  });
  batchShaders.set(count, batch);
  return batch;
}

// A WebGL1 preview and WebGL2 course can share Pixi's default shader.
// Choose at bind time so neither context changes the other's program.
class CourseBatches extends GlBatchAdaptor {
  override start(pipe: BatcherPipe, geometry: Geometry, shader: Shader) {
    const { renderer } = pipe;
    if (
      'gl' in renderer &&
      renderer.context.webGLVersion === 2 &&
      'maxTextures' in shader &&
      typeof shader.maxTextures === 'number'
    ) {
      shader = flatBatch(shader.maxTextures);
    }
    super.start(pipe, geometry, shader);
  }
}

// WebGL can already be registered by a preview or load lazily on first init.
extensions.remove(RenderScheduler, GlBatchAdaptor);
extensions.add(RenderScheduler, CourseSamplers, CourseBatches);

type Queue = Pick<PrepareSystem, 'upload'>;

/**
 * A WebGL context can share decoded artwork with another one, but must
 * upload its own copy. Pixi batches four sources per frame even if they
 * are already resident. Send just new or evicted sources on a restart.
 */
export class TextureUploads {
  private started = false;
  private unsupported?: WebGLRenderingContext;
  private readonly work = new AbortController();
  private readonly resident = new Set<TextureSource>();
  private readonly pending = new Map<TextureSource, Promise<void>>();

  private evict = (source: TextureSource) => {
    this.resident.delete(source);
  };

  /** Ask the actual play or export surface once. A separate WebGL1
   * probe can fail on a WebGL2 phone, or pass when this canvas is refused.
   * Preflight before Pixi can cache a failed renderer or start its scheduler. */
  reserve(canvas: HTMLCanvasElement, antialias = true) {
    const options: WebGLContextAttributes = {
      alpha: false,
      antialias,
      powerPreference: 'low-power',
      stencil: true,
    };
    const modern = canvas.getContext('webgl2', options);
    const gl = modern ?? canvas.getContext('webgl', options);
    if (!gl) return null;
    if (!('getExtension' in gl) || gl.isContextLost())
      throw new Error('No WebGL picture. Close other tabs and try again.');
    if (
      !modern &&
      !gl.getExtension('OES_vertex_array_object') &&
      !gl.getExtension('MOZ_OES_vertex_array_object') &&
      !gl.getExtension('WEBKIT_OES_vertex_array_object')
    ) {
      // Losing the live canvas now would also interrupt the next retry.
      this.unsupported = gl;
      throw new Error('The arena needs WebGL vertex array support.');
    }
    this.unsupported = undefined;
    // Pixi accepts an explicit WebGL2 context. For WebGL1 let it retrieve
    // this canvas's existing context without probing for WebGL2 again.
    return modern ? { context: modern } : { preferWebGLVersion: 1 as const };
  }

  private submit(queue: Queue, sources: Set<TextureSource>) {
    const batch = loadStep(
      'Graphics upload',
      () => queue.upload([...sources]),
      this.work.signal,
    )
      .then(() => {
        if (this.work.signal.aborted) return;
        for (const source of sources) {
          this.resident.add(source);
          source.once('unload', this.evict);
        }
      })
      .finally(() => {
        for (const source of sources) this.pending.delete(source);
      });
    for (const source of sources) this.pending.set(source, batch);
    return batch;
  }

  /** Free one idle image on this context, preserving the decoded source.
   * Pending or already evicted textures have no resident claim to release. */
  retire({ source }: Texture) {
    if (this.resident.has(source) && !this.pending.has(source)) source.unload();
  }

  /** True after this context uploads the source and until Pixi evicts it. */
  isResident({ source }: Texture) {
    return this.resident.has(source);
  }

  /** The deferred queue still needs the pixels until its last batch finishes. */
  uploading({ source }: Texture) {
    return this.pending.has(source);
  }

  /** Share pending uploads with a simultaneous hat preview or course retry. */
  async warm(queue: Queue, art: readonly Texture[]) {
    const requests = new Set<Promise<void>>();
    const missing = new Set<TextureSource>();
    for (const { source } of art) {
      if (this.resident.has(source)) continue;
      const pending = this.pending.get(source);
      if (pending) requests.add(pending);
      else missing.add(source);
    }
    if (missing.size) requests.add(this.submit(queue, missing));
    await Promise.all(requests);
    if (this.work.signal.aborted)
      throw new Error('Picture interrupted. Try again.');
  }

  private canSettle(
    renderer: Renderer,
    newPipeline: boolean,
  ): renderer is WebGLRenderer {
    return (
      (newPipeline || !this.started) &&
      'gl' in renderer &&
      !!renderer.gl.fenceSync
    );
  }

  /** Give uploads and shader probes a head start before the browser composites
   * the first frame. Never block the CPU waiting for the GPU. Old WebGL1 drivers
   * have no fence, and even a stalled driver cannot keep the guide hidden. */
  async settle(
    renderer: Renderer,
    cancelled?: AbortSignal,
    newPipeline = false,
  ) {
    if (!this.canSettle(renderer, newPipeline)) return;
    const { gl } = renderer;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    let expired = false;
    const timeout = setTimeout(() => {
      expired = true;
    }, 1100);
    try {
      gl.flush();
      while (!expired) {
        await new Promise((resume) => setTimeout(resume, 8));
        if (this.interrupted(gl, cancelled)) return;
        if (gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED) break;
      }
      this.started = true;
    } finally {
      clearTimeout(timeout);
      if (!gl.isContextLost()) gl.deleteSync(fence);
    }
  }

  private interrupted(gl: WebGL2RenderingContext, cancelled?: AbortSignal) {
    return cancelled?.aborted || this.work.signal.aborted || gl.isContextLost();
  }

  /** Stop all waits and remove listeners as the context is retired. */
  dispose(retiring?: Renderer) {
    this.work.abort();
    // Pixi calls loseContext during destruction, including on a failed last
    // readback. A second loss is a WebGL INVALID_OPERATION on WebKit.
    if (retiring && 'gl' in retiring && retiring.gl.isContextLost())
      delete retiring.context.extensions.loseContext;
    if (this.unsupported && !this.unsupported.isContextLost())
      this.unsupported.getExtension('WEBGL_lose_context')?.loseContext();
    this.unsupported = undefined;
    for (const source of this.resident) source.off('unload', this.evict);
    this.resident.clear();
  }
}
