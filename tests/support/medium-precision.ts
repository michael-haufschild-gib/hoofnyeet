import { DOMAdapter, type ICanvas } from 'pixi.js';

/** Construct Pixi effects with a WebGL1 medium-precision probe. Restore the
 * adapter even if a shader constructor rejects the supplied source. */
export function withMediumPrecision<T>(prepare: () => T): T {
  const adapter = DOMAdapter.get();
  DOMAdapter.set({
    ...adapter,
    createCanvas: () =>
      ({
        getContext: () => ({
          getShaderPrecisionFormat: () => ({ precision: 0 }),
          isContextLost: () => false,
        }),
      }) as unknown as ICanvas,
  });
  try {
    return prepare();
  } finally {
    DOMAdapter.set(adapter);
  }
}
