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

function glue() {
  return [
    ribbon(35, 23, '#274451'),
    ribbon(38, 16, '#269f96'),
    ribbon(39, 4, '#96eed1'),
    row(
      8,
      32,
      () => `
      <path d="M-50 4H50" stroke="#713d40" stroke-width="11"/>
      <path d="M-50 3H50" stroke="#f58a35" stroke-width="6"/>
      <path d="M-13 22V4Q-13 -3 -7 -4V-10H7V-4Q13 -3 13 4V22Z"
        stroke="#503340" stroke-width="3" fill="#ffe2a6"/>
      <path d="M-8 -6V-12H-5L-2 -22H2L5 -12H8V-6Z" stroke="#713d40" stroke-width="2" fill="#ff7328"/>
      <path d="M-11 2Q-8 -4 -3 -2L6 -2V14Q2 20 -1 14V5Q-6 2 -7 8V16H-11Z" fill="#fffcee"/>
      <path d="M-54 10H-24V22H-54ZM24 10H54V22H24Z" fill="#185f69"/>
      <path d="M-47 13H-33M31 13H45" stroke="#619e8b" stroke-width="3"/>
    `,
    ),
  ].join('');
}

function chapel() {
  return [
    ribbon(40, 18, '#3d264c'),
    ribbon(43, 4, '#c073a0'),
    ribbon(49, 5, '#765083'),
    row(
      8,
      33,
      () => `
      <path d="M-50 21V4L-55 0L-50 -9L-45 0L-50 4M50 21V4L45 0L50 -9L55 0L50 4"
        stroke="#452650" stroke-width="4" fill="#ffd574"/>
      <path d="M-49 -2Q-34 18 0 6Q34 18 49 -2" fill="none" stroke="#63395b" stroke-width="5"/>
      <path d="M-49 -3Q-34 16 0 5Q34 16 49 -3" fill="none" stroke="#f298ad" stroke-width="3"/>
      <path d="M-19 23L-16 -6C-16 -26 16 -26 16 -6L19 23Z"
        fill="#8a64a8" stroke="#42274f" stroke-width="3"/>
      <path d="M-13 18L-11 -7Q0 -22 11 -7L13 18Z" fill="#58386d"/>
      <path d="M0 9Q-15 -1 -7 -6Q-3 -8 0 -3Q6 -11 9 -4Q12 0 0 9Z" fill="#ff7696"/>
      <path d="M1 -5L-2 0H2L0 5" fill="none" stroke="#58386d" stroke-width="2"/>
    `,
    ),
  ].join('');
}

function vault() {
  return [
    ribbon(36, 22, '#28273a'),
    ribbon(39, 15, '#85183b'),
    ribbon(41, 6, '#f74551'),
    row(
      8,
      31,
      () => `
      <path d="M-45 26V-4H-34V26M34 26V-4H45V26" fill="#97653b" stroke="#352436" stroke-width="3"/>
      <path d="M-40 17V-4M39 17V-4" stroke="#ffcc5c" stroke-width="4"/>
      <rect x="-16" y="-17" width="32" height="43" rx="8" fill="#97e0cd" stroke="#342039" stroke-width="3"/>
      <path d="M-13 -5Q-4 -1 13 -5V19H-13Z" fill="#cf193c"/>
      <path d="M-8 -10V7" stroke="#fff8b0" stroke-width="3" opacity=".8"/>
      <path d="M-14 -15V-21H14V-15ZM-16 26V18H16V26Z" fill="#e99e38" stroke="#352436" stroke-width="3"/>
      <path d="M-12 20H12M-10 -19H10" stroke="#ffe67e" stroke-width="2"/>
      <path d="M0 0V13M-6 6H6" stroke="#fff3d0" stroke-width="4"/>
    `,
    ),
  ].join('');
}

function radio() {
  return [
    ribbon(38, 20, '#321e4d'),
    ribbon(41, 12, '#67408e'),
    ribbon(43, 2, '#f58dc6'),
    row(
      8,
      36,
      () => `
      <path d="M-55 6V-3M-48 11V-9M-41 7V-1M-34 4V-9M34 4V-9M41 7V-1M48 11V-9M55 6V-3"
        stroke="#422039" stroke-width="7"/>
      <path d="M-55 4V-2M-48 9V-8M-41 5V0M-34 2V-8M34 2V-8M41 5V0M48 9V-8M55 4V-2"
        stroke="#ffc149" stroke-width="3"/>
      <path d="M-23 21V-9L-12 -20H12L23 -9V21Z" fill="#ed5d55" stroke="#341e42" stroke-width="3"/>
      <path d="M-20 -10L-10 -20H10L20 -10V8L10 18H-10L-20 8Z" fill="#362140"/>
      ${gem(0, -1, 16, '#977594')}${gem(0, -1, 13, '#372944')}${gem(0, -1, 7, '#eb9042')}${gem(-2, -3, 3, '#ffe97a')}
    `,
    ),
  ].join('');
}

function hatchery() {
  return [
    ribbon(30, 11, '#61283c'),
    ribbon(32, 4, '#e78e46'),
    ribbon(44, 14, '#602138'),
    ribbon(46, 7, '#c65c34'),
    row(
      8,
      31,
      () => `
      <path d="M-53 26L-50 -6L-37 -4L-38 26ZM38 26V-4L51 -7L53 26Z"
        fill="#ae532f" stroke="#54223a" stroke-width="3"/>
      <path d="M-48 -2V13M43 -1V20" stroke="#ffba52" stroke-width="3"/>
      <path d="M-18 17C-21 -4 -10 -23 0 -23C10 -23 21 -4 18 17Z"
        fill="#ffe4a2" stroke="#54223a" stroke-width="3"/>
      ${gem(-9, -3, 4, '#e2673e')}${gem(8, 8, 5, '#e2673e')}${gem(-5, -13, 3, '#fffbcd')}
      <path d="M3 -22L-1 -12L5 -6L0 2L6 6" fill="none" stroke="#602138" stroke-width="3"/>
      <path d="M-22 25L-29 6L-14 15L-18 7L0 14L19 6L15 15L28 9L22 25Z"
        fill="#ef9c37" stroke="#61283c" stroke-width="3"/>
      <path d="M-17 17L-9 21M16 16L4 21" stroke="#ffec8b" stroke-width="3"/>
    `,
    ),
  ].join('');
}

function uranus() {
  return [
    ribbon(39, 19, '#2e215b'),
    ribbon(42, 12, '#6958b9'),
    ribbon(49, 4, '#56d9df'),
    row(
      8,
      32,
      () => `
      <path d="M-53 20Q-43 -5 -20 0L-21 13Q-37 3 -43 20M24 6Q45 11 52 -11L60 0Q50 24 23 18Z"
        fill="#e7e3fa" stroke="#483668" stroke-width="3"/>
      <path d="M-6 7V-19Q0 -25 6 -19V7Z" fill="#df8246" stroke="#391e46" stroke-width="3"/>
      <path d="M-2 -17V2" stroke="#ffe080" stroke-width="3"/>
      <path d="M-21 18Q-17 -1 -7 0V-4H7V0Q17 -1 21 18Z" fill="#ef4d6b" stroke="#391e46" stroke-width="3"/>
      <path d="M-14 13Q-11 3 -4 4" fill="none" stroke="#ffbd90" stroke-width="4"/>
      <rect x="-24" y="16" width="48" height="9" rx="4" fill="#be345e" stroke="#391e46" stroke-width="3"/>
      ${gem(-38, -4, 11, '#49345c')}${gem(-38, -4, 8.5, '#fff4d8')}${gem(-38, -4, 4, '#79506b')}
    `,
    ),
  ].join('');
}

const rails = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
  glue,
  chapel,
  vault,
  radio,
  hatchery,
  uranus,
};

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
