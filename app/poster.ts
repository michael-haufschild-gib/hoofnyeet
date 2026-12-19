/** Source widths in pixels shared by the HTML preload and title artwork.
 * Portrait sizes follow the fitted image inside the 197vw cover. */
export const titleDrawings = {
  buttercup: {
    widths: [640, 864, 1200],
    width: 1200,
    height: 958,
    alt: '',
    sizes: '(orientation: portrait) min(79vw, 37vh), min(50vw, 86vh)',
  },
  wordmark: {
    widths: [608, 816, 1088],
    width: 1088,
    height: 837,
    alt: 'Hoof & Yeet',
    sizes: '(orientation: portrait) min(77vw, 36vh), min(40vw, 69vh)',
  },
};

/** Build the responsive candidates used by both the HTML and React. */
export function posterSources(
  name: keyof typeof titleDrawings,
  format: 'avif' | 'webp',
) {
  return titleDrawings[name].widths
    .map((w) => `/arcade/${name}-${w}.${format} ${w}w`)
    .join(', ');
}
