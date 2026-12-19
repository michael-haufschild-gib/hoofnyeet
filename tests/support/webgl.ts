import { RenderTexture, type RenderOptions, WebGLRenderer } from 'pixi.js';

// Stand in for the native driver. Real Pixi still owns the render target,
// its listeners, canvas cache, scheduler and context lifetime.
class Context {
  lost = 0;
  getParameter() {
    return 8;
  }
  getShaderParameter() {
    return true;
  }
  getShaderPrecisionFormat() {
    return { precision: 23 };
  }
  getContextAttributes() {
    return { stencil: true };
  }
  isContextLost() {
    return this.lost > 0;
  }
  getExtension(name: string) {
    if (name !== 'WEBGL_lose_context') return null;
    return { loseContext: () => this.lost++ };
  }
}
export class LegacyContext extends Context {}

export function driver(context: Context) {
  const noop = () => {};
  return new Proxy(context, {
    get: (target, key) => Reflect.get(target, key) ?? noop,
  });
}

class Surface extends EventTarget {
  style = {};
  private readonly gl = driver(new Context());
  remove() {}
  getContext() {
    return this.gl;
  }
}

export function installDriver() {
  Object.assign(globalThis, {
    HTMLCanvasElement: Surface,
    WebGLRenderingContext: LegacyContext,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    window: globalThis,
    document: Object.assign(new EventTarget(), {
      body: { contains: () => true },
      createElement: () => new Surface(),
    }),
  });
}

export async function webglStage(antialias = false) {
  const renderer = new WebGLRenderer();
  await renderer.init({
    canvas: document.createElement('canvas'),
    antialias,
    resolution: antialias ? 2 : 1,
    skipExtensionImports: true,
  });
  return renderer;
}

export const drained = {
  blits: 0,
  copies: 0,
  frames: 0,
  samples: 0,
  retired: 0,
};

export async function prints(...attributes: string[]) {
  const renderer = await webglStage(true);
  const generated: RenderTexture[] = [];
  const calls = { ...drained };
  const gl = renderer.gl;
  Object.assign(gl, {
    createTexture: () => ({}),
    createFramebuffer: () => ({ index: ++calls.frames }),
    deleteFramebuffer: () => calls.frames--,
    createRenderbuffer: () => ({ index: ++calls.samples }),
    deleteRenderbuffer: () => calls.samples--,
    blitFramebuffer: () => calls.blits++,
    copyTexSubImage2D: () => calls.copies++,
    createProgram: () => ({}),
    LINK_STATUS: 35714,
    ACTIVE_ATTRIBUTES: 35721,
    ACTIVE_UNIFORMS: 35718,
    getProgramParameter: (_program: unknown, name: number) =>
      name === gl.ACTIVE_ATTRIBUTES
        ? attributes.length
        : name === gl.LINK_STATUS,
    getActiveAttrib: (_program: unknown, index: number) => ({
      name: attributes[index],
      type: 35664,
    }),
  });
  renderer.runners.prerender.add({
    prerender({ target }: RenderOptions) {
      if (target instanceof RenderTexture) {
        generated.push(target);
        target.source.once('destroy', () => calls.retired++);
      }
    },
  });
  return { renderer, generated, calls };
}
