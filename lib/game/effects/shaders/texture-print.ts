import {
  Container,
  Rectangle,
  type Text,
  RenderTexture,
  type GenerateTextureOptions,
  type Renderer,
  type RenderOptions,
  type TextureSource,
  type WebGLRenderer,
} from 'pixi.js';

type Release = (source: TextureSource) => void;

/** Retire this renderer's framebuffer, leaving the resolved GL texture
 * and any other consumers of its pixels alone. */
export function detachTarget(source: TextureSource, release: Release) {
  source.off('destroy', release, source, true);
  release(source);
}

// Pixi 8.16 registers one detach callback when it creates the target.
// Observe that exact registration before the first bind. Never pick an
// existing listener on the source or assume that it has no other owners.
function bindPrint(
  renderer: WebGLRenderer,
  surface: RenderTexture,
  keep: boolean,
) {
  const { source } = surface;
  if (!source.antialias) return;
  // Pixi inherits canvas antialiasing even for single-sample targets.
  // Clear it on the new texture before WebGL1 binds the framebuffer.
  if (!renderer.context.supports.msaa) {
    source.antialias = false;
    return;
  }
  if (!keep) return;
  const slot = source.listenerCount('destroy');
  renderer.renderTarget.getRenderTarget(surface);
  return source.listenerCount('destroy') === slot + 1
    ? source.listeners('destroy')[slot]
    : undefined;
}

type Picture = Container | GenerateTextureOptions;

// generateTexture allocates before render(), but only returns the handle
// after all draws succeed. Capture that private target during prerender so
// a failed shader or lost context doesn't leak the allocation on Retry.
function generate(renderer: Renderer, picture: Picture, keep: boolean) {
  if (!('gl' in renderer)) return renderer.generateTexture(picture);
  const root = picture instanceof Container ? picture : picture.target;
  let surface: RenderTexture | undefined;
  let release: Release | undefined;
  const capture = {
    prerender({ container, target }: RenderOptions) {
      if (surface || container !== root || !(target instanceof RenderTexture))
        return;
      surface = target;
      release = bindPrint(renderer, surface, keep);
    },
  };
  const runner = renderer.runners.prerender;
  runner.add(capture);
  try {
    const print = renderer.generateTexture(picture);
    if (release && print === surface) {
      // WebGL resolves at renderEnd. Readback needs only the resolved
      // pixels, never a second multisample target or a copy.
      detachTarget(print.source, release);
      print.source.antialias = false;
    }
    return print;
  } catch (error) {
    surface?.destroy(true);
    throw error;
  } finally {
    runner.remove(capture);
  }
}

/** A cached picture is drawn once and only sampled after that. */
export function printTexture(renderer: Renderer, picture: Picture) {
  return generate(renderer, picture, true);
}

/** Run an offscreen pipeline probe without retaining its render target. */
export function warmTexture(
  renderer: Renderer,
  picture: GenerateTextureOptions,
) {
  generate(renderer, picture, false).destroy(true);
}

/** Warm contiguous labels in their live order. Only the temporary parent
 * becomes a render group, so the labels batch normally back in the scene. */
export function warmLabels(renderer: Renderer, labels: readonly Text[]) {
  const target = new Container();
  const places = labels.map((label) => ({
    label,
    visible: label.visible,
    parent: label.parent,
    slot: label.parent?.getChildIndex(label),
  }));
  try {
    target.addChild(...labels);
    for (const label of labels) label.visible = true;
    warmTexture(renderer, { target, frame: new Rectangle(0, 0, 1, 1) });
  } finally {
    target.destroy();
    for (const { label, visible, parent, slot } of places) {
      label.visible = visible;
      if (parent && slot !== undefined) parent.addChildAt(label, slot);
    }
  }
}
