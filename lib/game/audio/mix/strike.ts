import type { Effect } from '../../catalogue/audio-assets';

/** Seconds from the opening of each stereo dive to its splat. The
 * liquid starts only on a physical strike, past a silent guard gap. */
export const SOLE_OFFSET = 0.34;
const air = {
  pitch: 1,
  level: 1.25,
  seconds: 0.312,
  priority: 3.2,
  solo: true,
};
const hit = {
  pitch: 1,
  level: 1.38,
  skip: SOLE_OFFSET,
  priority: 5,
  solo: true,
};
const reply = { pitch: 1, level: 1.22, priority: 3.3, solo: true };
const soprano = { pitch: 1, level: 1.24, priority: 4, solo: true };
const victim = { pitch: 1, level: 1.3, priority: 3.4, solo: true };

function stereoPrint(buffer?: AudioBuffer) {
  return buffer?.numberOfChannels === 2 && buffer.duration > SOLE_OFFSET;
}

/** Use the same cached recording twice. The old whistle remains ready
 * for archived rounds, clean stamps and a cold or declined shoe decode. */
export function cachedVoice(
  buffers: ReadonlyMap<string, AudioBuffer>,
  id: Effect,
  voices: { version?: number },
  gentle: boolean,
) {
  if (id === 'stomp' && !gentle && (voices.version ?? 0) >= 11) {
    const sheet = buffers.get('sole-heel') ?? buffers.get('sole-crack');
    if (stereoPrint(sheet)) return sheet;
  }
  return buffers.get(id);
}

/** Only these two leads cut off an incoming boot on the support tick. */
export function bootHit(id?: Effect) {
  return id === 'sole-heel' || id === 'sole-crack';
}

/** Whoever is singing behind the wreck. */
export function isSinger(id?: Effect) {
  return id === 'foley-aria' || !!id?.startsWith('solo-');
}

/** One of the victims has something to say. */
export function isRemark(id?: Effect) {
  return !!id?.startsWith('line-');
}

/** The soloists hold their own level even when debris fills the stage. */
export function lastTake(id: Effect, buffer?: AudioBuffer) {
  if (isSinger(id)) return soprano;
  if (isRemark(id)) return victim;
  if (id === 'stomp') return stereoPrint(buffer) ? air : undefined;
  if (bootHit(id)) return stereoPrint(buffer) ? hit : undefined;
  return id.startsWith('sole-') ? reply : undefined;
}
