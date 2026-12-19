import { type Container, MeshGeometry, type Texture } from 'pixi.js';

// Pixi v8 native mesh bindings, shared by locally articulated shader effects.
/**
 * The Pixi v8 vertex stage shared by the locally articulated shader effects.
 * It forwards the combined tint as `vColor` and `aUV` as `vUV` by default.
 * A clipped quad can pass an expression to crop both position and UVs.
 */
export function sceneVertex(position: string, rig = '', uv = 'aUV') {
  return `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
${rig}void main() {
  vec3 p = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(${position}, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
  vUV = ${uv};
  vColor = uWorldColorAlpha * uColor;
}
`;
}

/** Vertex shader for a local mesh on the gameplay stage. */
export const SCENE_MESH_VERTEX = sceneVertex('aPosition');

/**
 * A one-by-one quad with its corner at (`left`, `top`) in local units and UVs
 * spanning 0..1 across it; pass -0.5 to centre an axis, 0 to root it. The
 * caller scales the node to world units and must destroy the geometry.
 */
export function unitMeshQuad(left: number, top: number) {
  const geometry = new MeshGeometry({
    positions: new Float32Array([
      left,
      top,
      left + 1,
      top,
      left + 1,
      top + 1,
      left,
      top + 1,
    ]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    // MeshGeometry options require Uint32Array. Start empty so assigning
    // the native short indices below also updates the buffer's byte size.
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** Fit a centred unit quad to the same visible pixels as a resolution-one
 * filter. Edge impacts use the full UV range across the clipped rectangle.
 * The original contact stays in world coordinates for captions and rings. */
export function fitImpact(
  quad: Container,
  x: number,
  y: number,
  size: number,
  shot?: { w: number; h: number; world: Container },
) {
  if (!shot) {
    quad.renderable = true;
    quad.position.set(x, y);
    quad.scale.set(size);
    return;
  }
  const { world, w, h } = shot;
  const zoom = world.scale.x;
  const cx = x * zoom + world.x;
  const cy = y * zoom + world.y;
  const radius = size * zoom * 0.5;
  const left = Math.max(0, Math.floor(cx - radius));
  const top = Math.max(0, Math.floor(cy - radius));
  const right = Math.ceil(Math.min(w, cx + radius));
  const bottom = Math.ceil(Math.min(h, cy + radius));
  quad.renderable = right > left && bottom > top;
  if (!quad.renderable) return;
  quad.position.set(
    ((left + right) * 0.5 - world.x) / zoom,
    ((top + bottom) * 0.5 - world.y) / zoom,
  );
  quad.scale.set((right - left) / zoom, (bottom - top) / zoom);
}

/** Normalized coordinates of a single painting in a shared atlas. */
export function atlasBox(portrait: Texture, uv = new Float32Array(4)) {
  const { frame, source } = portrait;
  uv[0] = frame.x / source.width;
  uv[1] = frame.y / source.height;
  uv[2] = frame.width / source.width;
  uv[3] = frame.height / source.height;
  return uv;
}
