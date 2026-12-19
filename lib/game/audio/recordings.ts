import type { AudioId } from '../catalogue/audio-assets';
import { courseMediaPath, LoadBatch, loadStep } from '../load-step';
import { decodeSample } from './graph';

type Bank = readonly [
  path: string,
  cues: readonly (readonly [AudioId, number])[],
];
declare const __HOOF_SOUND_BANKS__: readonly Bank[];

type Download = (path: string, signal: AbortSignal) => Promise<ArrayBuffer>;
type Part = (signal: AbortSignal) => Promise<ArrayBuffer | undefined>;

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
  missing: AudioId[],
) {
  const cold = new Set(missing);
  for (const bank of __HOOF_SOUND_BANKS__)
    if (bank[1].every(([id]) => cold.has(id))) indexBank(bank, parts, download);
}

/** Share only cold, complete banks. Standalone effects, replays and
 * partially cached retries keep fetching just the recordings they need.
 * Retain compressed bytes only for the lifetime of this preparation. */
export function recordings(
  download: Download,
  files?: readonly AudioId[],
  cached?: ReadonlyMap<string, AudioBuffer>,
  pending?: ReadonlyMap<AudioId, unknown>,
) {
  const batch = files ? new LoadBatch() : undefined;
  const parts = new Map<AudioId, Part>();
  if (typeof __HOOF_SOUND_BANKS__ !== 'undefined' && files)
    selectBanks(
      parts,
      download,
      files.filter((id) => !cached?.has(id) && !pending?.has(id)),
    );
  // The native decoder and the transfer share one cancel and timeout.
  return (context: AudioContext, id: AudioId, owner: AbortSignal) =>
    loadStep(
      'Sound',
      async (signal) => {
        const data = await recording(id, signal, download, parts.get(id));
        if (signal.aborted)
          throw new DOMException('Audio cancelled', 'AbortError');
        return decodeSample(context, data, id);
      },
      owner,
      batch,
    );
}
