import { Mesh, MeshGeometry, type Texture } from 'pixi.js';

/** A bendable atlas strip with short triangle indices for older WebGL 1. */
export function strip(label: string, texture: Texture, segments: number) {
  const indices: number[] = [];
  for (let j = 0; j < segments * 2; j += 2)
    indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
  const floats = (segments + 1) * 4;
  const geometry = new MeshGeometry({
    positions: new Float32Array(floats),
    uvs: new Float32Array(floats),
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array(indices);
  return new Mesh({ label, geometry, texture });
}
