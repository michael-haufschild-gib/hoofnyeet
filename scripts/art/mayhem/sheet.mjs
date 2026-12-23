import sharp from 'sharp';

/** AVIF quality for actors the camera shows close up. */
export const CLOSE_UP = 62;

/** Save a finished picture in both formats the game can ask for. Every
 * browser reads WebP. AVIF is about half as big at the same sharpness, and
 * full chroma keeps the outlines clean. Resolves the size of the WebP. */
export async function savePicture(picture, file, webp, quality = 58) {
  await picture
    .clone()
    .avif({ quality, effort: 6, chromaSubsampling: '4:4:4' })
    .toFile(file + '.avif');
  return picture.webp(webp).toFile(file + '.webp');
}

/** Lay cut-out drawings on a clear page and save it. */
export function saveSheet(layers, { width, height }, file) {
  const page = sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite(layers);
  return savePicture(page, file, { quality: 82, effort: 6, alphaQuality: 90 });
}
