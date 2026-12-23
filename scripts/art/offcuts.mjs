// The top row of the wedding sheet and the popcorn sit nearly on the seam.
// Cut the original paintings before lifting the blue, then centre each cut
// by its opaque silhouette. The face sockets use the same 256 px coordinates.
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { unkeyBlue } from './chroma.mjs';
import { castCells } from './rivals/sheet.mjs';
import { footCells } from './foot-cells.mjs';

const sheets = [
  [
    'butchers',
    ['farm', 'candy', 'carnival', 'office', 'moon', 'afterlife'],
    [512, 512, 512],
    [541, 982],
    [532, 1017],
  ],
  [
    'leftovers',
    ['reef', 'feast', 'jurassic', 'opera', 'gut', 'clock'],
    [500, 475, 485],
    [509, 1011],
    [510, 1000],
  ],
  [
    'donations',
    ['glue', 'chapel', 'vault', 'radio', 'hatchery', 'uranus'],
    [509, 507, 523],
    [506, 1004],
    [536, 951],
  ],
  [
    'leftfeet',
    ['morgue', 'flume', 'aviary', 'crypt', 'noon', 'nebula'],
    [475, 462, 450],
    [492, 1040],
    [492, 1040],
  ],
];

const clear = { r: 0, g: 0, b: 0, alpha: 0 };

// Work in the 256px coordinates of the finished puppet. The lead edge
// follows an existing ink seam: neck, cone, crown, beak, jaw or axle.
// On the other piece leave a narrow overlap inside the moving joint.
const joints = {
  farm: 'M0 0H165V51L133 62L120 68L106 71Q105 106 53 114L60 142H0Z',
  candy: 'M78 0H180V34L161 36L158 54Q155 67 119 65L110 49L107 32L88 24Z',
  carnival:
    'M77 0H177L167 20L156 28L154 49Q147 60 139 62L126 58L110 64Q93 58 94 31L87 26Z',
  office: 'M52 0H228V61L202 70Q177 83 173 99L73 86L80 58L52 51Z',
  moon: 'M113 0H222V44L141 62L136 85H126L129 59L113 47Z',
  afterlife: 'M40 0H216V39L160 40L115 39L53 35Z',
  reef: 'M40 0H226L191 65L176 67L177 78Q131 65 80 79L79 68L61 60Z',
  feast: 'M150 0H256V65L198 78L190 98L168 123Q149 120 139 102L151 82L133 56Z',
  jurassic:
    'M0 169L31 170L38 172L42 170L47 175L56 171L61 176L67 171L72 180L80 171L87 179L95 171L101 177L122 169L130 158L165 163L189 167Q196 170 194 182L210 202L256 223V256H0Z',
  opera: 'M0 0H256V69L203 83L191 87L189 94Q142 55 67 98L63 89L0 77Z',
  gut: 'M28 0H233V115L176 115L164 108L159 121Q131 109 97 121L96 115L28 111Z',
  clock: 'M0 208L93 182L117 176L118 169H126V176L153 182H256V256H0Z',
  glue: 'M79 0H212V72L171 74L164 60L157 52L145 65L145 102Q123 110 91 98L91 74Z',
  chapel:
    'M0 0H256V122L184 128L180 111L161 108Q129 73 95 108L77 111L71 128L0 124Z',
  vault:
    'M0 218L104 213L112 197L112 184H128L128 208L148 211L160 210L160 189L170 181L206 175H256V256H0Z',
  radio:
    'M0 0H256V102L217 128L203 136L191 136Q164 156 141 150Q108 155 71 132L54 129L0 120Z',
  hatchery: 'M67 0H206V44L168 51Q134 66 109 64L100 43L64 39Z',
  uranus: 'M0 145L44 151L56 161L72 156L84 160L84 173L71 186L73 216L55 237H0Z',
  morgue: 'M166 0H256V139L209 133L194 81L200 61L188 43L173 40Z',
  flume: 'M182 0H256V104L190 104L177 115L166 112L177 62Z',
  aviary: 'M83 0H167V58L136 78L104 97L86 79Z',
  crypt: 'M183 34L256 33V128H173L174 76L138 69L138 58L169 55Z',
  noon: 'M13 0H223V76L178 88L157 65Q120 65 81 78L46 93L20 78Z',
  nebula: 'M103 0H163V74L142 72L128 65L103 69Z',
};

const below = new Set(['jurassic', 'clock', 'vault', 'uranus']);

async function masks(world) {
  const width = ['afterlife', 'moon', 'clock', 'vault', 'uranus'].includes(
    world,
  )
    ? 0
    : 4;
  const matte = (outline) =>
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">' +
        '<path fill="white" stroke="black" stroke-width="' +
        outline +
        '" stroke-linejoin="round" d="' +
        joints[world] +
        '"/></svg>',
    );
  const mask = matte(0);
  const inset = await sharp(matte(width))
    .flatten({ background: '#000000' })
    .extractChannel(0)
    .raw()
    .toBuffer();
  const body = await sharp({
    create: { width: 256, height: 256, channels: 3, background: '#000' },
  })
    .joinChannel(inset, { raw: { width: 256, height: 256, channels: 1 } })
    .png()
    .toBuffer();
  return { mask, body };
}

async function pack(world, square) {
  const { mask, body } = await masks(world);
  const top = below.has(world) ? 96 : 0;
  const base = await sharp(square)
    .composite([{ input: body, blend: 'dest-out' }])
    .png()
    .toBuffer();
  const cap = await sharp(square)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const part = await sharp(cap)
    .extract({ left: 0, top, width: 256, height: 160 })
    .png()
    .toBuffer();
  return sharp({
    create: { width: 512, height: 512, channels: 4, background: clear },
  }).composite([
    { input: base, top: 0, left: 0 },
    { input: part, top: 256, left: 0 },
    ...(await castCells(world)),
    ...(await footCells(world, 416)),
  ]);
}

async function offcut(sheet, world, left, right, top, bottom) {
  const area = { left, top, width: right - left, height: bottom - top };
  const cell = await unkeyBlue(
    sharp('assets/source-art/offcuts/' + sheet + '.png').extract(area),
    world === 'morgue',
  );
  const pixels = await cell
    .linear([1, 1, 1, 1.55], [0, 0, 0, -68])
    .png()
    .toBuffer();
  const trimmed = await sharp(pixels)
    .trim({ background: clear, threshold: 18 })
    .png()
    .toBuffer();
  const tile = await sharp(trimmed)
    .resize(244, 244, { fit: 'contain', kernel: 'linear', background: clear })
    .png()
    .toBuffer();
  const square = await sharp(tile)
    .extend({ top: 6, bottom: 6, left: 6, right: 6, background: clear })
    .png()
    .toBuffer();
  const sheetArt = await pack(world, square);
  for (const quality of [76, 72, 68, 64, 60, 56, 52, 48]) {
    const pixels = await sheetArt
      .clone()
      .webp({ quality, alphaQuality: 92, effort: 5 })
      .toBuffer();
    if (pixels.length >= 48 * 1024) continue;
    await writeFile('public/arcade/offcut-' + world + '.webp', pixels);
    console.log(world, pixels.length, quality);
    return;
  }
  throw Error('Oversize venue sheet for ' + world);
}

for (const [sheet, worlds, seam, upper, lower] of sheets) {
  for (const [i, world] of worlds.entries()) {
    const x = i % 3;
    const row = i < 3 ? upper : lower;
    const edges = [0, row[0], row[1], 1536];
    const top = i < 3 ? 0 : seam[x];
    const bottom = i < 3 ? seam[x] : 1024;
    await offcut(sheet, world, edges[x], edges[x + 1], top, bottom);
  }
}
