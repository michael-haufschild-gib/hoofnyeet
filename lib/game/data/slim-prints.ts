/** The smallest picture an AVIF decoder accepts: one white pixel. */
const PROBE = [
  'AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAA',
  'AAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAA',
  'AAAAAB0AAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAA',
  'AAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAEAAAAB',
  'AAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAlbWRhdBIACgc4',
  'AAbQENBpMhAf8mKE4AAWAAAQkDWTv52e',
].join('');

/** Sheets their scripts save in both formats. */
const SHEETS =
  /^\/arcade\/(?:(?:ground|grudge|jaw|kit(?!-(?:actions|lens)\.)|lodger|mayhem|party|solo|special|wipeout)-.+|broadside|cargo|giggle-guts|passengers|surrender|understudies)\.webp$/;

/** Course backdrops that are printed from a lossless painting. */
const BACKDROPS =
  /^\/arcade\/(?:borrowed-farm|chapel|clock|feast|glue|gut|hatchery|jurassic|opera|radio|reef|uranus|vault)\.webp$/;

/** Whether an AVIF of this WebP is shipped next to it. */
export function hasSlimPrint(path: string) {
  return SHEETS.test(path) || BACKDROPS.test(path);
}

const CHOICE =
  'image-set(url(a.avif) type("image/avif"), url(a.webp) type("image/webp"))';

/** Whether a style sheet can offer both formats. Browsers that only understand
 * <picture> have to keep the WebP for every sheet the page draws as well. */
export function choosesInStyles() {
  return !!globalThis.CSS?.supports('background-image', CHOICE);
}

async function probe() {
  if (typeof createImageBitmap !== 'function') return false;
  const bytes = Uint8Array.from(atob(PROBE), (char) => char.charCodeAt(0));
  const pixel = new Blob([bytes], { type: 'image/avif' });
  // A browser without the decoder rejects. That is the answer, not an error.
  const [read] = await Promise.allSettled([createImageBitmap(pixel)]);
  if (read.status === 'rejected') return false;
  read.value.close();
  return true;
}

let modern: Promise<boolean> | undefined;

/** The smaller file of a sheet where this browser can turn it into pixels,
 * otherwise the path itself. The browser is only asked once. */
export async function slimPrint(path: string) {
  if (!hasSlimPrint(path)) return path;
  if (path.startsWith('/arcade/kit-') && !choosesInStyles()) return path;
  modern ??= probe();
  return (await modern) ? path.replace(/webp$/, 'avif') : path;
}
