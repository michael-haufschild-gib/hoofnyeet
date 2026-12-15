// Draw long runs of detail at build time. The renderer repeats the six strips
// out of the same sheet as the crowd, without extra vector paths or filters.
import sharp from 'sharp';

function repeat(total, paint) {
  return Array.from({ length: total }, (_, i) => paint(i)).join('');
}

function dot(x, y, r, fill) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
}

function strip(y, h, fill) {
  return `<rect x="-2" y="${y}" width="1028" height="${h}" fill="${fill}"/>`;
}

function board(y) {
  return [
    strip(y, 12, '#653246'),
    strip(y + 2, 8, '#cf723a'),
    strip(y + 2, 3, '#ffba50'),
    repeat(
      8,
      (i) => `
      <path fill="#a54930" d="M${i * 128 + 13} ${y + 6}l35 1 -5 -2 64 3 -53 1 -4 -1 -31 0z"/> `,
    ),
  ].join('');
}

function prairie() {
  return [
    board(29),
    board(47),
    repeat(
      8,
      (i) => `
      <g transform="translate(${i * 128 + 32},59) rotate(${[-3, 6, -6, 3][i % 4]})">
        <path d="M-9 0V-37L-6-42H9V0" fill="#a84433" stroke="#693446" stroke-width="2"/>
        <path d="M-8 0V-37L-6-41H8V-37H2L-1 0" fill="#ffc35d"/>
        <path d="M-6 0V-35H3L1 0Z" fill="#e3893e"/>
        ${dot(0, -24, 2.8, '#63373e')}${dot(-0.5, -25, 1.3, '#eed6a2')}
      </g>`,
    ),
    strip(56, 4, '#44933f'),
    repeat(
      16,
      (i) => `
      <g transform="translate(${20 + i * 64 + (i % 5) * 4} 58)">
        <path d="M-16 2Q-17 -3 -26 -6Q-9 -8 -6 -4Q-9 -10 -4 -17Q0 -14 0 -6Q7 -16 13 -14L7 -5Q15 -10 22 -10L16 2" fill="#498640"/>
        <path d="M-12 2L-18 -4Q-7 -3 -4 -1L-6 -12L3 -2Q7 -8 17 -8L10 2" fill="#a8d940"/>
        ${i % 3 === 2 ? '' : dot(8, -9, 4.6, '#fffcdb') + dot(8, -9, 2, '#ff9a27')}
      </g>`,
    ),
  ].join('');
}

function sweets() {
  return [
    strip(40, 20, '#8b335b'),
    strip(45, 13, '#da753e'),
    strip(53, 3, '#ffa15b'),
    repeat(
      32,
      (i) => `
      <g transform="translate(${16 + i * 32} 40)">
        ${dot(0, 0, 10, '#8b335b')}${dot(0, -1, 9, '#ff8abc')}
        <path d="M-8 4Q0 0 -3 -9H6Q6 2 -4 6" fill="#fff8d6"/>
        <path d="M6 6L-6 17" stroke="#ffcd7f" stroke-width="3"/>
      </g>`,
    ),
    strip(30, 11, '#8b335b'),
    strip(31, 7, '#f1a0a7'),
    strip(32, 4, '#ffeebb'),
    repeat(
      8,
      (i) => `
      <g transform="translate(${64 + i * 128} 17)">
        <path d="M-5 42V3H5V42" fill="#ffeebc" stroke="#8b335b" stroke-width="2"/>
        ${dot(0, 6, 13, '#8c3360')}${dot(0, 6, 10, i % 2 ? '#62dad1' : '#ff5462')}
        <path d="M0 6Q2 0 6 5T2 14Q-8 15 -9 6T2 -4" fill="none" stroke="#fff1c0" stroke-width="3"/>
      </g>`,
    ),
  ].join('');
}

function midway() {
  const colors = ['#ff7080', '#ffd74b', '#69d8e7'];
  return [
    strip(53, 7, '#412246'),
    strip(55, 3, '#db693c'),
    repeat(
      8,
      (i) => `
      <g transform="translate(${i * 128} 15)">
        <path d="M0 22Q64 43 128 22" fill="none" stroke="#4b2253" stroke-width="9"/>
        <path d="M0 21Q64 42 128 21" fill="none" stroke="#ffaa36" stroke-width="4"/>
        <path d="M57 43V5H71V43" fill="#ad325d" stroke="#492443" stroke-width="2"/>
        <path d="M60 41V11" stroke="#ff6e53" stroke-width="4"/>
        ${dot(64, 6, 11, '#492443')}${dot(64, 6, 8.5, '#f27931')}${dot(64, 5, 6, '#fffbb6')}
        ${repeat(
          4,
          (j) => `
          <path d="M${j * 30 + 9} ${j === 1 || j === 2 ? 29 : 24}l10 14 10-14Z"
            fill="${colors[(i + j) % 3]}" stroke="#48274d" stroke-width="2"/>`,
        )}
      </g>`,
    ),
  ].join('');
}

function paperwork() {
  return [
    strip(45, 15, '#344151'),
    strip(47, 10, '#537c83'),
    strip(47, 2, '#a8c4bb'),
    repeat(
      8,
      (i) => `
      <g transform="translate(${i * 128 + 34} 19)">
        <rect x="-11" width="22" height="38" rx="3" fill="#475563" stroke="#2a3542" stroke-width="2"/>
        <rect x="-8" y="4" width="5" height="32" rx="2" fill="#85a392"/>
        ${dot(0, 4, 7, '#2f3245')}${dot(0, 4, 5, '#e65533')}${dot(0, 2, 2, '#ffd273')}
        <g transform="translate(59 35) rotate(${((i % 3) - 1) * 4})">
          <path d="M-20 0H23v-19H-20Z" fill="#fff1c5" stroke="#605658" stroke-width="2"/>
          <path d="M-19-13h32m-29 5h38m-40 4h32" stroke="#bca472" stroke-width="2"/>
        </g>
      </g>`,
    ),
    strip(27, 16, '#343442'),
    strip(29, 11, '#ffcf48'),
    repeat(
      32,
      (i) => `<path d="M${i * 32 + 6} 40l9 -11h13l-9 11Z" fill="#353248"/>`,
    ),
    strip(29, 2, '#fff2bb'),
  ].join('');
}

function cheese() {
  return [
    strip(38, 22, '#342a68'),
    strip(42, 15, '#514191'),
    strip(43, 3, '#948edb'),
    strip(23, 8, '#57348c'),
    strip(25, 4, '#62edff'),
    repeat(
      8,
      (i) => `
      <g transform="translate(${i * 128 + 28} 35)">
        <path d="M-18 25L-10 -20H8L18 25" fill="#9187cf" stroke="#342253" stroke-width="3"/>
        <path d="M-12 23L-6 -14H2V23" fill="#c4caeb"/>
        ${dot(0, -16, 9, '#342253')}${dot(0, -16, 6.5, '#bbfd62')}${dot(0, -17, 3, '#fffbc6')}
        <path d="M22 12h55m-52 5h47" stroke="#35295b" stroke-width="3"/>
        <path d="M87 11l7 5 -7 5m9 -10l7 5 -7 5" stroke="#81e9fd" stroke-width="3" fill="none"/>
      </g>`,
    ),
  ].join('');
}

function pool() {
  return [
    strip(42, 18, '#246385'),
    strip(44, 9, '#73e7e4'),
    strip(56, 3, '#4da3be'),
    repeat(
      16,
      (i) => `
      <g transform="translate(${i * 64 + 32} 39)">
        <path d="M0 8V19M-29 11H29" fill="none" stroke="#3187ac" stroke-width="2"/>
        <rect x="-30" y="-6" width="60" height="13" rx="6" fill="${i % 2 ? '#ff645b' : '#fff7da'}" stroke="#474269" stroke-width="2.5"/>
        <path d="M-25 -2H21" stroke="#ffecbb" stroke-width="3" stroke-linecap="round"/>
      </g>`,
    ),
    repeat(
      4,
      (i) => `
      <g transform="translate(${i * 256 + 70} 31) rotate(-22)">
        <circle r="16" fill="none" stroke="#573158" stroke-width="12"/>
        <circle r="16" fill="none" stroke="#fff7da" stroke-width="8"/>
        <circle r="16" fill="none" stroke="#ff665f" stroke-width="8" stroke-dasharray="12.57"/>
      </g>`,
    ),
  ].join('');
}

const parks = {
  farm: prairie,
  candy: sweets,
  carnival: midway,
  office: paperwork,
  moon: cheese,
  afterlife: pool,
};

async function railTile(park) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="128" viewBox="0 0 1024 64">
    ${park()}
  </svg>`;
  return sharp(Buffer.from(svg)).resize(1024, 64).png().toBuffer();
}

/** A single small atlas owns the six courses' moving audience and rail. */
export async function packStands(names, tiles) {
  const frames = {};
  const layers = tiles.map(({ input }, i) => {
    const left = 8 + i * 168;
    frames[names[i]] = { left, top: 0, width: 128, height: 128 };
    return { input, left, top: 0 };
  });
  for (const [i, [id, park]] of Object.entries(parks).entries()) {
    const top = 128 + i * 64;
    layers.push({ input: await railTile(park), left: 0, top });
    frames[id + 'Rail'] = { left: 0, top, width: 1024, height: 64 };
  }
  const sheet = sharp({
    create: {
      width: 1024,
      height: 512,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });
  return { image: sheet.composite(layers), frames };
}
