import sharp from 'sharp';
import { KITS } from '../../lib/game/catalogue/kits.ts';

// Horizontal bands cross both seams. Keep posts, lights and other interruptions
// inside the repeat, and leave the top of the strip open for the fans’ faces.
function ribbon(y, height, fill) {
  return `<rect x="-2" y="${y}" width="1028" height="${height}" fill="${fill}"/>`;
}

function row(count, y, draw) {
  return Array.from({ length: count }, (_, i) => {
    const x = (1024 / count) * (i + 0.5);
    return `<g transform="translate(${x} ${y})">${draw(i)}</g>`;
  }).join('');
}

function gem(x, y, r, fill) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
}

function reef() {
  return [
    ribbon(31, 27, '#13475d'),
    ribbon(34, 20, '#027c87'),
    ribbon(37, 4, '#5bdacc'),
    ribbon(52, 2, '#51bda5'),
    row(
      16,
      45,
      () => `
      <path d="M-25 -11v20M25 -11v20" stroke="#164154" stroke-width="3"/>
      ${gem(0, 0, 11, '#542841')}${gem(0, 0, 9, '#ffbb4d')}${gem(0, 0, 6, '#116b87')}
      ${gem(-2, -3, 2, '#9cfcee')}
    `,
    ),
    row(
      8,
      23,
      (i) => `
      <path fill="${i % 2 ? '#fc6b73' : '#fd9754'}" stroke="#562444" stroke-width="2.5"
        d="M-13 35L-9 14Q-25 7 -20 -2Q-13 -6 -14 4L-7 6V-11Q-2 -17 2 -10V-1Q8 3 10 -8Q19 -14 18 -4Q18 7 4 11L9 35Z"/>
      <path d="M-4 28L-1 10M-3 -8V-4" stroke="#ffda95" stroke-width="3"/>
      ${gem(24, -9, 4, '#b3fffc')}${gem(31, 0, 2.7, '#62ecff')}
    `,
    ),
  ].join('');
}

function feast() {
  return [
    ribbon(35, 23, '#693041'),
    ribbon(38, 16, '#ad5933'),
    ribbon(39, 3, '#ffbf4b'),
    row(
      32,
      37,
      (i) => `
      <path fill="${i % 2 ? '#c44046' : '#ffe7a8'}" d="M-16 0H16V9L0 18L-16 9Z"/>
      <path d="M-16 5H16L0 14Z" fill="#75244b" opacity=".27"/>
    `,
    ),
    row(
      8,
      30,
      () => `
      <path d="M-14 19Q-2 21 -5 -4H5Q2 21 14 19V26H-14Z" fill="#eca637" stroke="#57223a" stroke-width="3"/>
      <path d="M-3 13V18H3V13M-9 22H4" stroke="#fff8be" stroke-width="3"/>
      <path d="M-7 -3L-5 -14H5L7 -3Z" fill="#ffecb0" stroke="#633142" stroke-width="2"/>
      <path d="M-13 -4Q0 17 13 -4Z" fill="#ffcd39" stroke="#8d4034" stroke-width="2"/>
      <path d="M0 -11Q-9 -14 2 -22Q10 -14 0 -11" fill="#ffef8c" stroke="#ef6a35" stroke-width="2"/>
    `,
    ),
  ].join('');
}

function jurassic() {
  return [
    ribbon(40, 18, '#4c3740'),
    ribbon(42, 11, '#865139'),
    ribbon(43, 4, '#eda95a'),
    row(
      16,
      34,
      (i) => `
      <g transform="scale(0.92 1) rotate(${i % 2 ? -14 : 14})">
        <path d="M-10 23L-4 1Q-15 -8 -6 -13L2 -9Q13 -19 14 -6L6 2L5 23Z"
          fill="#ffebbb" stroke="#4c303c" stroke-width="3"/>
        <path d="M-3 21L0 -4L4 -1L2 21Z" fill="#d59474"/>
      </g>
      <path d="M-14 8L11 16M-15 16L14 8" stroke="#613948" stroke-width="8"/>
      <path d="M-14 7L11 15M-15 15L14 7" stroke="#c4e553" stroke-width="4"/>
    `,
    ),
    ribbon(49, 9, '#442d45'),
    row(
      8,
      49,
      () => `
      <path d="M-18 9Q-12 -3 -23 -12Q-5 -12 -2 -5Q2 -16 18 -21L10 -6L22 -10L13 9Z"
        fill="#83b82d" stroke="#3f412d" stroke-width="2"/>
      <path d="M-13 -8L-4 7M11 -11L4 7" stroke="#d9ed69" stroke-width="3"/>
    `,
    ),
  ].join('');
}

function opera() {
  return [
    ribbon(50, 8, '#491e49'),
    ribbon(52, 3, '#f19834'),
    ribbon(28, 9, '#541e49'),
    ribbon(31, 3, '#ffd354'),
    row(
      8,
      32,
      (i) => `
      <path d="M-62 -3H62Q0 47 -62 -3Z" fill="${i % 2 ? '#b1224f' : '#d72d43'}" stroke="#592045" stroke-width="3"/>
      <path d="M-52 1Q0 31 52 1Q0 36 -52 1" fill="#721746"/>
      <path d="M-59 0Q0 44 59 0" stroke="#ffbe4c" stroke-width="3" fill="none"/>
      <path d="M-6 25L-4 -8H4L6 25Z" fill="#e0783d" stroke="#541942" stroke-width="3"/>
      <path d="M-4 22L-1 -5L1 20Z" fill="#ffe369"/>
      ${gem(0, -9, 11, '#55234a')}${gem(0, -10, 8, '#ffaf42')}${gem(0, -12, 5, '#fff1b6')}
    `,
    ),
  ].join('');
}

function gut() {
  return [
    ribbon(40, 18, '#732449'),
    ribbon(43, 11, '#dc4876'),
    ribbon(25, 16, '#792348'),
    ribbon(28, 8, '#eb6a91'),
    row(
      16,
      41,
      (i) => `
      <g transform="scale(1 ${i % 2 ? 0.67 : 1})">
      <path d="M-19 10Q-22 -3 -15 -10Q-7 -20 -13 -26Q2 -31 6 -20Q6 -10 17 -6L23 9Q1 23 -19 10Z"
        fill="${i % 3 ? '#f98697' : '#f4698b'}" stroke="#732244" stroke-width="3"/>
      <path d="M-5 -21Q1 -16 -5 -10L-10 -3" stroke="#ffd49d" fill="none" stroke-width="4"/>
      <path d="M-14 8Q1 19 18 4Q8 9 -14 8Z" fill="#ad2f64"/>
      </g>
      <g transform="translate(0 ${i % 2 ? 7 : 0})">${gem(21, -18, 7, '#6d2c5b')}${gem(21, -18, 5, '#cdf549')}${gem(20, -20, 2, '#fff7af')}</g>
    `,
    ),
  ].join('');
}

function clock() {
  return [
    ribbon(37, 21, '#38265b'),
    ribbon(40, 13, '#87638e'),
    ribbon(41, 3, '#ca94ab'),
    row(
      32,
      46,
      () => `<rect x="-6" y="-2" width="12" height="8" fill="#403162" rx="2"/>`,
    ),
    row(
      8,
      32,
      (i) => `
      <g transform="rotate(${i % 2 ? 10 : -10})">
        ${[0, 45, 90, 135]
          .map(
            (a) => `<rect x="-5" y="-22" width="10" height="44" rx="2"
           transform="rotate(${a})" fill="#f69e36" stroke="#512456" stroke-width="2"/>`,
          )
          .join('')}
        ${gem(0, 0, 18, '#512456')}${gem(0, 0, 16, '#ffba49')}${gem(0, 0, 12, '#542c59')}${gem(0, 0, 10, '#ffe8ac')}
        <path d="M-1 -7V0L6 3" fill="none" stroke="#682959" stroke-width="3" stroke-linecap="round"/>
        ${gem(0, 0, 2.5, '#eb5243')}
      </g>
    `,
    ),
  ].join('');
}

const rails = { reef, feast, jurassic, opera, gut, clock };

/** One double-resolution SVG downsample, indexed in the same order as the atlas. */
export function tourRails() {
  const rows = Object.keys(KITS)
    .map((id, i) => `<g transform="translate(0 ${i * 64})">${rails[id]()}</g>`)
    .join('');
  const height = Object.keys(KITS).length * 64;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="${height * 2}"
    viewBox="0 0 1024 ${height}" stroke-linejoin="round">${rows}</svg>`;
  return sharp(Buffer.from(svg)).resize(1024, height);
}
