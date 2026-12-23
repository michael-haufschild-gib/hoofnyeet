import type { AudioId } from '../catalogue/audio-assets';
import { courseMediaPath, LoadBatch, loadStep } from '../load-step';
import { decodeSample } from './graph';
import { compactPrint } from './envelope';

type Bank = readonly [
  path: string,
  cues: readonly (readonly [AudioId, number])[],
];
declare const __HOOF_SOUND_BANKS__: readonly Bank[];

type Download = (path: string, signal: AbortSignal) => Promise<ArrayBuffer>;
type Part = (signal: AbortSignal) => Promise<ArrayBuffer | undefined>;

// decodeAudioData resamples into its context. The short 22.05 kHz prints
// can stay at their original rate until a voice actually plays. A single
// offline context owns no speaker or ongoing render loop.
const decoders = new WeakMap<AudioContext, BaseAudioContext>();
function chooseDecoder(live: AudioContext) {
  if (live.sampleRate <= 22050 || typeof OfflineAudioContext !== 'function')
    return live;
  try {
    return new OfflineAudioContext(1, 1, 22050);
  } catch {
    // A device with a context limit can still use the hardware decoder.
    return live;
  }
}

async function preparePrint(
  context: AudioContext,
  data: ArrayBuffer,
  id: AudioId,
  signal: AbortSignal,
) {
  let decoder = decoders.get(context);
  if (!decoder) {
    decoder = chooseDecoder(context);
    decoders.set(context, decoder);
  }
  if (decoder !== context) {
    try {
      return await decodeSample(decoder, data.slice(0), id);
    } catch (error) {
      // The offline decoder took ownership of a copy. Retry with the
      // original bytes, then keep the live decoder for this device.
      if (signal.aborted) throw error;
      decoders.set(context, context);
    }
  }
  return decodeSample(context, data, id);
}

async function readBank(path: string, signal: AbortSignal, download: Download) {
  try {
    return await download(path, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    return 'individual' as const;
  }
}

function indexBank(bank: Bank, parts: Map<AudioId, Part>, download: Download) {
  const [path, cues] = bank;
  let response: ReturnType<typeof readBank> | undefined;
  let size = 0;
  for (const [id, length] of cues) {
    const start = size;
    size += length;
    parts.set(id, async (signal) => {
      // Every member is shared across courses. Back cancels the entire
      // bank. A CDN missing this build can still serve the public MP3s.
      response ??= readBank(path, signal, download);
      const data = await response;
      // decodeAudioData takes ownership. Give it only this recording.
      return data !== 'individual' && data.byteLength === size
        ? data.slice(start, start + length)
        : undefined;
    });
  }
}

async function recording(
  id: AudioId,
  signal: AbortSignal,
  download: Download,
  part?: Part,
) {
  if (part) {
    const data = await part(signal);
    if (signal.aborted) throw new DOMException('Audio cancelled', 'AbortError');
    if (data) return data;
  }
  return download(courseMediaPath(`/audio/${id}.mp3`), signal);
}

function selectBanks(
  parts: Map<AudioId, Part>,
  download: Download,
  files: readonly AudioId[],
  cached?: ReadonlyMap<string, AudioBuffer>,
  pending?: ReadonlyMap<AudioId, unknown>,
) {
  if (typeof __HOOF_SOUND_BANKS__ === 'undefined') return;
  const cold = new Set(
    files.filter((id) => !cached?.has(id) && !pending?.has(id)),
  );
  for (const bank of __HOOF_SOUND_BANKS__)
    if (bank[1].every(([id]) => cold.has(id))) indexBank(bank, parts, download);
}

// Register the whole late batch in SampleRequests together, but keep at
// most six transfers or native decoder jobs active. If the caller aborts
// a queued slot, loadStep rejects it before it can take ownership of bytes.
function queued(
  read: (
    context: AudioContext,
    id: AudioId,
    signal: AbortSignal,
  ) => Promise<AudioBuffer>,
) {
  let free = 6;
  const waiting: (() => void)[] = [];
  return async (context: AudioContext, id: AudioId, owner: AbortSignal) => {
    if (free) free--;
    else await new Promise<void>((ready) => waiting.push(ready));
    try {
      return await read(context, id, owner);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
}

/** Share only cold, complete banks. Standalone effects, replays and
 * partially cached retries keep fetching just the recordings they need.
 * Retain compressed bytes only for the lifetime of this preparation. */
export function recordings(
  download: Download,
  files?: readonly AudioId[],
  cached?: ReadonlyMap<string, AudioBuffer>,
  pending?: ReadonlyMap<AudioId, unknown>,
  later = false,
) {
  const batch = files ? new LoadBatch() : undefined;
  const parts = new Map<AudioId, Part>();
  if (files) selectBanks(parts, download, files, cached, pending);
  // The native decoder and the transfer share one cancel and timeout.
  const read = (context: AudioContext, id: AudioId, owner: AbortSignal) =>
    loadStep(
      'Sound',
      async (signal) => {
        const data = await recording(id, signal, download, parts.get(id));
        if (signal.aborted)
          throw new DOMException('Audio cancelled', 'AbortError');
        return batch && compactPrint(data)
          ? preparePrint(context, data, id, signal)
          : decodeSample(context, data, id);
      },
      owner,
      batch,
    );
  return later ? queued(read) : read;
}
