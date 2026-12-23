import type { Effect } from '../../catalogue/audio-assets';
import { bootHit, isRemark, isSinger } from './strike';

/** Live effect. All times are audio context seconds. The audible tail
 * ends at until, while the decoded buffer can keep playing up to end. */
export interface Track {
  action?: 'hit' | 'move';
  until: number;
  borrowed?: boolean;
  id?: Effect;
  priority: number;
  gain: GainNode;
  at: number;
  end: number;
  windLevel?: number;
}

interface Stage {
  version?: number;
  values(): Iterable<Track>;
}

// Only protect the first jaw closure when borrowing a spent tail at
// capacity. A fresh pickup always gets the slot it could have used.
function rank(voice: Track, now: number, action?: Track['action']) {
  if (voice.borrowed && now - voice.at < 0.092) return 0;
  if (action !== 'hit' && voice.action && now - voice.at < 0.06) return 2;
  return voice.priority;
}
const quiet = (v: Track, at: number) => v.priority < 3 && v.until <= at;

/** Pick a source to retire at the given audio context time in seconds,
 * leaving the map unchanged. An incidental spray (negative priority) may
 * borrow a spent tail, then yield even to a soft pickup. */
export function voiceToRelease<K>(
  voices: ReadonlyMap<K, Track>,
  now: number,
  priority: number,
  action?: Track['action'],
) {
  let victim: K | undefined;
  let spent: K | undefined;
  let lowest = priority;
  for (const [voice, meta] of voices) {
    if (quiet(meta, now)) spent ??= voice;
    const current = rank(meta, now, action);
    if (current >= lowest) continue;
    victim = voice;
    lowest = current;
  }
  if (action || lowest < 0) return spent ?? victim;
  return victim;
}

// The glide builds into a broadband roar just as the airborne gag lands.
// Move only that bed out of the way. Either take can start first, and a
// second stunt should extend the dip without multiplying it.
function partWind(wind: Track, stunt: Track) {
  const at = Math.max(wind.at, stunt.at);
  if (Math.min(wind.end, stunt.end) <= at) return;
  const gain = wind.gain.gain;
  const level = (wind.windLevel ??= gain.value);
  gain.cancelScheduledValues(at);
  gain.setTargetAtTime(level * 0.3, at, 0.014);
  gain.setTargetAtTime(level, stunt.end, 0.08);
}

// The wind clears spent debris while passing behind a held note.
function dive(other: Track, incoming: Track) {
  const { at } = incoming;
  const gain = other.gain.gain;
  if (other.priority < 3 && other.at < at - 0.1)
    gain.setTargetAtTime(gain.value * 0.5, at, 0.029);
  if (isSinger(other.id) && other.end > at + 0.11)
    incoming.gain.gain.value *= 0.9;
}

// Only the physical crack can interrupt the singer. Let any concurrent
// attack play its first 100 ms, then make room for the gag on the lift.
function splat(other: Track, incoming: Track) {
  const gain = other.gain.gain;
  if (isSinger(other.id))
    gain.setTargetAtTime(gain.value * 0.28, incoming.at, 0.012);
  else if (other.priority <= 3 && other.end > incoming.at + 0.14)
    gain.setTargetAtTime(gain.value * 0.35, incoming.at + 0.1, 0.025);
}

// Every word of the joke has to be understood. Loose debris can wait.
function hush(other: Track, incoming: Track) {
  if (other.priority >= 3) return;
  const gain = other.gain.gain;
  gain.setTargetAtTime(gain.value * 0.4, incoming.at, 0.03);
}

function answer(other: Track, incoming: Track) {
  if (!bootHit(other.id)) return;
  const gain = other.gain.gain;
  gain.setTargetAtTime(gain.value * 0.35, incoming.at, 0.016);
}

function role(id?: Effect) {
  if (id === 'stomp') return dive;
  if (isRemark(id) || id?.startsWith('solo-')) return hush;
  if (id?.startsWith('sole-') && !bootHit(id)) return answer;
  return undefined;
}

function curtain(voices: Stage, incoming: Track, offset: boolean) {
  if ((voices.version ?? 0) < 11) return;
  const blend = offset && bootHit(incoming.id) ? splat : role(incoming.id);
  if (!blend) return;
  for (const other of voices.values())
    if (other.end > incoming.at) blend(other, incoming);
}

/** Make room only for a real overlap, with no additional audio nodes. */
export function leadMix(voices: Stage, incoming: Track, offset: boolean) {
  const glide = incoming.id === 'wind';
  if (!glide && !incoming.id?.startsWith('special-'))
    return curtain(voices, incoming, offset);
  for (const other of voices.values()) {
    if (glide && other.id?.startsWith('special-')) partWind(incoming, other);
    if (!glide && other.id === 'wind') partWind(other, incoming);
  }
}
