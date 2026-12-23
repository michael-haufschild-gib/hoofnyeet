/** Source widths shared by the preload and the title. Portrait artwork fits
 * the 197vw cover. Compact landscape uses 46% and 35% of the 98-unit cover
 * in title-layout.css, where each unit is at most max(5.6px, 1.75vh).
 * Round up to keep the print sharp without an extra download on rotation. */
export const titleDrawings = {
  buttercup: {
    // 1024 covers 430 CSS pixels at 3x without decoding the desktop sheet.
    widths: [640, 864, 1024, 1200],
    width: 1200,
    height: 1080,
    alt: '',
    sizes:
      '(orientation: portrait) min(79vw, 37vh), (max-height: 500px) min(46vw, max(253px, 79vh)), min(50vw, 86vh)',
  },
  wordmark: {
    widths: [608, 816, 1088],
    width: 1088,
    height: 837,
    alt: 'Hoof & Yeet',
    sizes:
      '(orientation: portrait) min(77vw, 36vh), (max-height: 500px) min(35vw, max(193px, 61vh)), min(40vw, 69vh)',
  },
};

/** Build the responsive candidates used by both the HTML and React. */
export function posterSources(
  name: keyof typeof titleDrawings,
  format: 'avif' | 'webp',
) {
  // The articulated print supersedes a single cutout at the same widths.
  const revision = '?rig=1';
  return titleDrawings[name].widths
    .map((w) => `/arcade/${name}-${w}.${format}${revision} ${w}w`)
    .join(', ');
}
