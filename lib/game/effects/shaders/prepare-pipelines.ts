import {
  Container,
  Mesh,
  Rectangle,
  Sprite,
  Texture,
  type Filter,
  type Renderer,
  type Geometry,
  type Shader,
} from 'pixi.js';
import { selectProgram } from './procedural-program';
import { warmTexture } from './texture-print';

/** Compile real pipelines on small owned targets without touching the scene,
 * sampling a gameplay event, or advancing any live effect clock. */
export function prepareFilters(renderer: Renderer, filters: readonly Filter[]) {
  for (const filter of filters) {
    const enabled = filter.enabled;
    const probe = new Sprite(Texture.WHITE);
    probe.width = probe.height = 16;
    probe.filters = [filter];
    try {
      filter.enabled = true;
      warmTexture(renderer, { target: probe, resolution: 1 });
    } finally {
      filter.enabled = enabled;
      probe.filters = null;
      probe.destroy();
    }
  }
}

type PipelineMesh = Mesh<Geometry, Shader>;

function borrow(renderer: Renderer, { geometry, shader }: PipelineMesh) {
  selectProgram(renderer, shader);
  return new Mesh({ geometry, shader });
}

/**
 * Warm one mesh or an entire group on a single 16×16 target. Only the probe
 * nodes belong to this pass. Copies outside the probe share its program
 * without adding draws. Live meshes keep their parents, visibility,
 * geometry and shaders even if the renderer rejects a draw.
 */
export function prepareMesh(
  renderer: Renderer,
  source: PipelineMesh | readonly PipelineMesh[],
  copies?: readonly Pick<PipelineMesh, 'shader'>[],
) {
  if (copies) for (const { shader } of copies) selectProgram(renderer, shader);
  const single = source instanceof Mesh;
  const target = single ? borrow(renderer, source) : new Container();
  try {
    if (!single) {
      for (const mesh of source) target.addChild(borrow(renderer, mesh));
    }
    warmTexture(renderer, {
      target,
      frame: new Rectangle(-1, -1, 2, 2),
      resolution: 8,
    });
  } finally {
    target.destroy({ children: true });
  }
}
