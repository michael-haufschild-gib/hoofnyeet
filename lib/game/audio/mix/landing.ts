import type { AudioId, AudioKit } from '../../catalogue/audio-assets';

// A missed jump can hit a piano at 1.05 s, a saucer at 1.75 s or a
// baler at 2.15 s. Keep those three in the launch set even on Quick.
// The first uses of the remaining sounds are over five seconds out.
const late = new Set<AudioId>([
  'laugh',
  'organ-windup',
  'wet-baler',
  'monster-belch',
  'goose',
  'glassbreak',
  'fanfare',
  'insurance',
  'hell-burp',
  'contralto',
  'donkey-punch',
  'sausage-march',
  'upgrade',
  'barbershop',
  'giblet-burp',
  'giblet-squeak',
]);

/** Keep whole master packets together in both the build and the player. */
export function landingOnly(id: AudioId) {
  return late.has(id);
}

/** Feed alternating banks in first-use order, balancing the two tails. */
export function landingQueue(files: readonly AudioId[]) {
  return [...late].filter((id) => files.includes(id));
}

/** Tours, saved challenges and slow connections retain their full
 * up-front cast. On a cold Quick launch we have the entire runway and
 * flight to decode these cues after the first interactive frame. */
export function canStreamLanding(
  kit: AudioKit | undefined,
  version: number,
  browser = globalThis.navigator,
) {
  if (version < 11 || kit?.mode !== 'quick') return false;
  if (!browser || !('connection' in browser)) return true;
  const link = browser.connection;
  if (!link || typeof link !== 'object') return true;
  if (
    'effectiveType' in link &&
    (link.effectiveType === '2g' || link.effectiveType === 'slow-2g')
  )
    return false;
  return !(
    'downlink' in link &&
    typeof link.downlink === 'number' &&
    link.downlink < 1.5
  );
}
