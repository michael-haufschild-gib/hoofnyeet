import { ribbon, row, gem } from './rail-elements.mjs';
function morgue() {
  return [
    ribbon(26, 29, '#28405b'),
    ribbon(29, 6, '#90e8f6'),
    ribbon(37, 13, '#4584ad'),
    row(
      16,
      36,
      (i) => `
      <path fill="#fff" stroke="#244663" stroke-width="3" d="M-27 -13L-7 -12L4 -17L18 -11L27 -13V-2H16L10 13L5 -2H-9L-17 ${i % 2 ? 21 : 9}L-21 -2H-27Z"/>
      <path fill="#82dde9" d="M-26 -8L9 -6L-12 -4L-16 2L-17 -5Z"/>`,
    ),
    row(
      8,
      35,
      () => `
      <path fill="#ff9c37" stroke="#4d2d4b" stroke-width="2.5" d="M0 -12L12 -4V22H-12V-4Z"/>
      ${gem(0, -4, 2.5, '#4d2d4b')}<path d="M-6 10H6M0 4V16" stroke="#94313f" stroke-width="5"/>`,
    ),
  ].join('');
}

function flume() {
  return [
    ribbon(27, 29, '#324268'),
    ribbon(31, 21, '#65e2df'),
    row(
      16,
      32,
      () => `
   <path d="M-28 14L-17 0H14L-1 14Z" fill="#fffbe0"/>
   <path d="M-38 17H38" stroke="#2486a9" stroke-width="4"/>`,
    ),
    row(
      8,
      35,
      () => `
   <circle r="16" fill="none" stroke="#5d2e4d" stroke-width="15"/>
   <circle r="16" fill="none" stroke="#ff4a47" stroke-width="10"/>
   <circle r="16" fill="none" stroke="#fffce1" stroke-width="10" stroke-dasharray="10 15" stroke-dashoffset="5"/>`,
    ),
  ].join('');
}

function aviary() {
  return [
    ribbon(23, 34, '#643656'),
    ribbon(26, 6, '#ffe095'),
    row(
      16,
      34,
      () => `
    <path d="M-26 -2Q0 44 26 -2" fill="#a63153" stroke="#ffbf51" stroke-width="4"/>
    <path d="M-22 2Q0 21 22 2" fill="none" stroke="#ef6c64" stroke-width="4"/>`,
    ),
    row(
      8,
      35,
      () => `
    <path d="M-4 21V0H4V21M0 0C-32 -11 -9 -29 0 -6C9 -29 32 -11 0 0" stroke="#492146" stroke-width="3" fill="#ebaa42"/>
    ${gem(0, 0, 8, '#ffdf81')}${gem(0, 0, 5, '#e6276a')}`,
    ),
  ].join('');
}

function crypt() {
  return [
    ribbon(28, 30, '#573450'),
    ribbon(32, 20, '#b48479'),
    ribbon(34, 5, '#ecbc91'),
    row(
      16,
      36,
      (i) => `
   <path d="M-29 -3H27V13H-29Z" fill="#614461"/>
   <path d="M-28 14L-18 4L-8 14L2 4L12 14L22 4" stroke="#${i % 2 ? 'e5a749' : 'dd7866'}" stroke-width="5" fill="none"/>`,
    ),
    row(
      8,
      21,
      () => `
   <path fill="#ffdda6" stroke="#523950" stroke-width="3" d="M-9 8C-32 -14 31 -18 9 8V17H-9Z"/>
   ${gem(-5, 4, 4, '#523950')}${gem(5, 4, 4, '#523950')}
   <path d="M-3 12V17M3 12V17" stroke="#523950" stroke-width="2"/>`,
    ),
  ].join('');
}

function noon() {
  return [
    ribbon(24, 16, '#4c2c43'),
    ribbon(27, 5, '#ffe6b4'),
    ribbon(32, 5, '#ce7038'),
    ribbon(43, 14, '#542941'),
    ribbon(46, 6, '#bf5e30'),
    row(
      8,
      34,
      () => `
    <path d="M-10 23L-12 -15L0 -24L12 -15L10 23Z" fill="#eb9746" stroke="#503049" stroke-width="4"/>
    <path d="M-11 -10L-12 -16L0 -25L12 -16L14 -6L9 -8L6 -1L3 -10L-3 -13Z" fill="#fffcf5"/>
    <path d="M0 -5L5 4L15 6L7 12L9 22L0 17L-9 22L-7 12L-15 6L-5 4Z" fill="#ffd559" stroke="#643748" stroke-width="2"/>
    ${gem(0, 9, 3, '#fffadb')}`,
    ),
  ].join('');
}

function nebula() {
  return [
    ribbon(28, 26, '#432b64'),
    ribbon(31, 19, '#bd6032'),
    ribbon(32, 4, '#ffe06e'),
    row(
      16,
      41,
      () => `
    <path d="M-32 2H32" stroke="#6c345c" stroke-width="6"/>
    ${gem(0, 2, 9, '#3b2245')}${gem(0, 2, 6, '#4feff8')}${gem(-2, -1, 2, '#fff')}`,
    ),
    row(
      8,
      28,
      () => `
     <path d="M-3 -16C-21 -19 -27 17 -10 12C0 21 32 5 19 -3C15 -10 10 -16 -3 -16Z" fill="#fffbe2" stroke="#522747" stroke-width="3"/>
     ${gem(0, 0, 10, '#fc7909')}${gem(-1, -2, 8, '#ffc33a')}${gem(-4, -5, 3, '#fffbd2')}`,
    ),
  ].join('');
}

export const fourthRails = { morgue, flume, aviary, crypt, noon, nebula };
