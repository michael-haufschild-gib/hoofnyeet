import {
  Filter,
  type FilterOptions,
  type FilterSystem,
  type RenderSurface,
  type Texture,
  getMaxFragmentPrecision,
  GlProgram,
  type GlProgramOptions,
  Shader,
  type Renderer,
} from 'pixi.js';

// Keep the inputs to fract small. Large multipliers overflow mediump or
// round to whole numbers, leaving flames, pollen and sparks with no noise.
const MEDIUM_HASH = `
float hash(vec2 p) {
  vec2 q = fract(p * vec2(0.1031, 0.11369));
  float h = fract(dot(q, q.yx + vec2(3.17, 4.37)));
  return fract(h * (h + 7.31));
}
`;

/**
 * Use Pixi's cached capability probe at shader creation. Pixi supplies the
 * single float precision declaration. If the shader samples noise, prepend
 * either its original hash or the bounded variant for older WebGL1 devices.
 */
export function proceduralProgram(vertex: string, fragment: string, hash = '') {
  const preferredFragmentPrecision = getMaxFragmentPrecision();
  const noise =
    hash && preferredFragmentPrecision !== 'highp' ? MEDIUM_HASH : hash;
  return {
    vertex,
    fragment: noise + fragment,
    preferredFragmentPrecision,
  };
}

// Pixi links GLSL 100 twice to assign sorted attribute locations. These
// shaders already use GLSL 300 inputs and outputs. On WebGL2, opt into
// Pixi's single-link path, keeping the hash and precision chosen above.
function program(source: GlProgramOptions, modern: boolean) {
  if (!modern) return GlProgram.from(source);
  const header = '#version 300 es\n';
  return GlProgram.from({
    ...source,
    vertex: header + source.vertex,
    fragment: header + source.fragment,
  });
}

/** Queue the existing program on this GL context. Reflection is deferred
 * to its actual warmup pass, after the other links are in flight. */
export function linkScene(renderer: Renderer, source: GlProgramOptions) {
  if ('gl' in renderer)
    renderer.shader?.precompile(program(source, webGL2(renderer)));
}

interface SceneOptions {
  gl: GlProgramOptions;
  resources: Record<string, unknown>;
  modern?: boolean;
}

/** Restoring on another WebGL version changes only the program.
 * Live poses, texture bindings and uniform groups stay with their mesh. */
export class SceneShader extends Shader {
  private readonly source: GlProgramOptions;
  private modern: boolean;

  constructor({ gl, resources, modern = false }: SceneOptions) {
    super({ glProgram: program(gl, modern), resources });
    this.source = gl;
    this.modern = modern;
  }

  select(modern: boolean) {
    if (this.modern === modern) return;
    this.glProgram = program(this.source, modern);
    this.modern = modern;
  }
}

function webGL2(renderer: Renderer) {
  return 'gl' in renderer && renderer.context?.webGLVersion === 2;
}

/** A filter can first appear in the wardrobe, a course warmup or a live
 * frame. Pick its program at Pixi's common binding point for all three. */
export class SceneFilter extends Filter {
  private readonly source: GlProgramOptions;
  private modern = false;

  constructor({
    gl,
    ...options
  }: FilterOptions & Omit<SceneOptions, 'modern'>) {
    super({ ...options, glProgram: program(gl, false) });
    this.source = gl;
  }

  override apply(
    system: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clear: boolean,
  ) {
    const modern = webGL2(system.renderer);
    if (this.modern !== modern) {
      this.glProgram = program(this.source, modern);
      this.modern = modern;
    }
    super.apply(system, input, output, clear);
  }
}

/** Match a warmup or live mesh to its renderer before binding. Ordinary
 * Pixi shaders in the same pass keep their original programs. */
export function selectProgram(renderer: Renderer, shader: Shader | null) {
  if (shader instanceof SceneShader) shader.select(webGL2(renderer));
}
