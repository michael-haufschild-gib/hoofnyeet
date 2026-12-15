import fs from 'node:fs/promises';
import sharp from 'sharp';

/** Each denture and the trampoline's fleshy web keep a clear sampled edge. */
export async function packGnashers() {
  const art = 'assets/source-art/arcade/gnashers.png';
  const slices = [
    ['upperPlate', 10, 386],
    ['lowerPlate', 488, 267],
    ['tongueBed', 838, 165],
  ];
  const frames = {};
  const layers = [];
  const background = { r: 0, g: 0, b: 0, alpha: 0 };
  let top = 4;
  for (const [id, y, height] of slices) {
    const cut = await sharp(art)
      .extract({ left: 8, top: y, width: 1520, height })
      .png()
      .toBuffer();
    const { data: input, info } = await sharp(cut)
      .trim({ background, threshold: 12 })
      .resize(469)
      .linear([1, 1, 1, 255 / 246], [0, 0, 0, -4])
      .png()
      .toBuffer({ resolveWithObject: true });
    const left = Math.floor((512 - info.width) / 2);
    frames[id] = { left, top, width: info.width, height: info.height };
    layers.push({ input, left, top });
    top += info.height + 4;
  }
  if (top > 256)
    throw new Error(
      'Biting edge crosses the sheet by ' + (top - 256) + ' pixels',
    );
  // The eyes and teeth share a print. Keep the eye untrimmed, since the
  // glass shader measures the iris against the corners of the original.
  const witness = { left: 70, top: 260, width: 372, height: 248 };
  const input = await sharp('assets/source-art/arcade/eyewitness.png')
    .resize(witness.width, witness.height)
    .linear([1, 1, 1, 255 / 246], [0, 0, 0, -4])
    .png()
    .toBuffer();
  frames.eyewitness = witness;
  layers.push({ input, left: witness.left, top: witness.top });
  await sharp({ create: { width: 512, height: 512, channels: 4, background } })
    .composite(layers)
    .webp({ quality: 81, effort: 5, alphaQuality: 94, smartSubsample: true })
    .toFile('public/arcade/gnashers.webp');
  await fs.writeFile(
    'lib/game/art/gnashers-frames.json',
    JSON.stringify(frames, null, 2) + '\n',
  );
}
