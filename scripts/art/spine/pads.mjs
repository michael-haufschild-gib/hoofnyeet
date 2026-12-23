// Only the three menu illustrations. The live controls use painted caps.
import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

const performers = 'assets/source-art/controls/performers.png';
const sheriff = 'assets/source-art/spine/pads.png';
const background = '#00000000';
const size = 96;

// Both original paintings have three 512px columns. Their row edges differ.
async function icon(path, left, top, height) {
  const art = await unkeyBlue(
    sharp(path).extract({ left, top, width: 512, height }),
  );
  const ink = await art.linear([1, 1, 1, 1.5], [0, 0, 0, -62]).png().toBuffer();
  return sharp(ink)
    .trim({ background, threshold: 19 })
    .resize(size - 6, size - 6, { fit: 'contain', background })
    .png()
    .toBuffer();
}

const actions = [
  await icon(performers, 0, 0, 511), // Jump
  await icon(sheriff, 512, 991, 545), // Yeet
  await icon(performers, 512, 0, 511), // Run
];
const { size: bytes } = await sharp({
  create: { width: 3 * size, height: size, channels: 4, background },
})
  .composite(actions.map((input, i) => ({ input, left: i * size + 3, top: 3 })))
  .webp({ quality: 83, alphaQuality: 92, effort: 6 })
  .toFile('public/arcade/kit-actions.webp');
console.log('kit-actions', bytes);
