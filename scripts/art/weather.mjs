import fs from 'node:fs/promises';
import sharp from 'sharp';

const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const original = (part) => sharp('assets/source-art/arcade/' + part + '.png');
const frames = {};
const layers = [];

// Cut characters out of their transparent gutters before scaling to avoid
// picking up pigment from the neighbouring cell. Both bills line up exactly.
async function sprite(key, image, left, top, width, height) {
  const { data: input, info } = await image
    .resize(width, height, { fit: 'inside' })
    .linear([1, 1, 1, 255 / 246], [0, 0, 0, -4])
    .png()
    .toBuffer({ resolveWithObject: true });
  const frame = { left, top, width: info.width, height: info.height };
  if (left + frame.width > 1022 || top + frame.height > 510)
    throw new Error('Weather atlas overflow: ' + key);
  frames[key] = frame;
  layers.push({ input, left, top });
}

async function prop(right, bottom) {
  return sharp(
    await original('windfall')
      .extract({
        left: right ? 627 : 0,
        top: bottom ? 548 : 0,
        width: 627,
        height: bottom ? 706 : 548,
      })
      .png()
      .toBuffer(),
  ).trim({ background: clear, threshold: 10 });
}
await sprite('barometer', original('barometer'), 4, 4, 504, 228);
await sprite('singed', original('barometer-fried'), 516, 4, 504, 228);
await sprite('xray-head', original('xray-head'), 4, 244, 210, 255);
await sprite('moustache', await prop(false, false), 222, 240, 284, 102);
await sprite('bowler', await prop(true, false), 258, 346, 213, 156);
await sprite('frog', await prop(false, true), 516, 242, 238, 260);
await sprite('herring', await prop(true, true), 764, 276, 252, 190);

await sharp({
  create: { width: 1024, height: 512, channels: 4, background: clear },
})
  .composite(layers)
  .webp({ quality: 81, alphaQuality: 92, effort: 5, smartSubsample: true })
  .toFile('public/arcade/weather.webp');
await fs.writeFile(
  'lib/game/art/weather-frames.json',
  JSON.stringify(frames, null, 2) + '\n',
);
