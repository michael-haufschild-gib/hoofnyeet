// The edit uses the last cell of react.png extended by 15px above and
// below. Paint only inside the socket, leaving the original nose, helmet
// and hair in place. Target coordinates live on the 192px face grid.
import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';
const source = 'assets/source-art/spine/eyes.png';
const masks = [
  [
    216,
    220,
    130,
    104,
    'M217,245 L234,240 Q237,218 290,221 L342,222 346,287 Q316,345 236,307 L219,291Z',
  ],
  [
    348,
    220,
    108,
    78,
    'M353 222 L414 222 455 244 455 288 403 290 Q382 288 361 295 L352 286Z',
  ],
];

export async function lids() {
  const pixels = await (await unkeyBlue(sharp(source))).png().toBuffer();
  return Promise.all(
    masks.map(async ([x, y, w, h, outline], i) => {
      const draw = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 554 554"><path fill="white" d="${outline}"/></svg>`,
      );
      const mask = await sharp(draw).blur(2).png().toBuffer();
      const patch = await sharp(pixels)
        .composite([{ input: mask, blend: 'dest-in' }])
        .png()
        .toBuffer();
      const input = await sharp(patch)
        .resize(554, 554)
        .extract({ left: x, top: y, width: w, height: h })
        .png()
        .toBuffer();
      const tile = await sharp(input)
        .resize(w / 2, h / 2, { kernel: 'linear' })
        .png()
        .toBuffer();
      return { input: tile, left: i * 80 + 6, top: 1926 };
    }),
  );
}
