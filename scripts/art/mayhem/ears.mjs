import sharp from 'sharp';
import { key } from './key.mjs';

// node scripts/art/mayhem/ears.mjs
// Put the empty Santa hat and the ears that come through it next to each
// other. The ears are their own drawing because they take the coat colour.
const root = 'assets/source-art/mayhem/';
/** Outlines in half pixels from (300, 230) of the worn picture, and where each
 * ear stands in its hole of the empty hat. */
const EARS = [
  {
    outline:
      '318,292 317,250 321,180 334,120 354,75 380,46 402,38 430,41 465,68 501,104 527,145 542,190 548,240 546,282 532,298 510,318 488,345 460,362 412,374 372,367 351,345 341,318',
    from: { left: 458, top: 248, width: 117, height: 170 },
    to: { left: 460, top: 218, width: 117 },
  },
  {
    outline:
      '702,132 711,100 724,70 744,48 764,42 791,54 821,79 846,114 860,150 863,180 848,183 820,178 800,170 786,154 756,144 740,130 722,134',
    from: { left: 650, top: 250, width: 83, height: 73 },
    to: { left: 660, top: 236, width: 100 },
  },
];

function svg(inside) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${inside}</svg>`,
  );
}

async function ear({ outline, from, to }) {
  const input = svg(
    `<polygon transform="translate(300 230) scale(0.5)" points="${outline}"/>`,
  );
  const cut = await sharp(root + 'xmas-worn.png')
    .ensureAlpha()
    .composite([{ input, blend: 'dest-in' }])
    .png()
    .toBuffer();
  return {
    input: await sharp(cut).extract(from).resize(to.width).png().toBuffer(),
    left: 1024 + to.left,
    top: to.top,
  };
}

// Whatever is behind the holes must not show through them.
const lining = svg(
  '<g fill="#4a0a10"><ellipse cx="517" cy="339" rx="60" ry="47" transform="rotate(-32 517 339)"/><ellipse cx="706" cy="301" rx="42" ry="20" transform="rotate(20 706 301)"/></g>',
);
const { data, info } = await key(root + 'xmas-shell.png', false);
await sharp({
  create: { width: 2048, height: 1024, channels: 3, background: '#0000ff' },
})
  .composite([
    { input: lining, left: 0, top: 0 },
    { input: data, raw: info, left: 0, top: 0 },
    ...(await Promise.all(EARS.map(ear))),
  ])
  .png()
  .toFile(root + 'xmas-headwear.png');
