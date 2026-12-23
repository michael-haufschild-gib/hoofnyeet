// node scripts/art/controls.mjs
// Blank, painted button faces. Keep the text out of the print so every
// combination of device size, language and binding stays sharp.
import sharp from 'sharp';
import { unkeyBlue } from './chroma.mjs';

const source = 'assets/source-art/controls/';
const path = source + 'caps.png';
const { width, height } = await sharp(path).metadata();
const background = { r: 0, g: 0, b: 0, alpha: 0 };
for (const [n, name] of [
  [0, 'blue'],
  [1, 'orange'],
  [4, 'gold'],
  [2, 'green'],
]) {
  const job = await unkeyBlue(
    sharp(path).extract({
      left: ((n % 2) * width) / 2,
      top: (Math.floor(n / 2) * height) / 3,
      width: width / 2,
      height: height / 3,
    }),
    true,
  );
  const crop = await job
    .linear([1, 1, 1, 1.55], [0, 0, 0, -68])
    .png()
    .toBuffer();
  await sharp(crop)
    .trim({ background, threshold: 13 })
    .resize(384, 224, { fit: 'fill' })
    .webp({ quality: 86, effort: 6 })
    .toFile('public/arcade/pad-' + name + '.webp');
}
