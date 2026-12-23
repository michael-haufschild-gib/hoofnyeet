import type { TestContext } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { HorseAudio } from '../../../lib/game/audio';
import {
  courseMedia,
  versionCourseMedia,
} from '../../../scripts/vite/course-media';

/** Base Quick loadout for the shared course checks. */
export const quick = { mode: 'quick', equipment: ['spring'] } as const;
/** All banks and the exact transforms installed by the production build. */
export const media = courseMedia();
const rows = versionCourseMedia().config().define.__HOOF_SOUND_BANKS__;
/** Byte signature of each decoded packet. */
export const signature = (take: Uint8Array) =>
  createHash('sha256').update(take).digest('hex');

/** A native decoder stand-in with controllable CDN responses. */
export function booked(t: TestContext) {
  const requests: string[] = [];
  const decoded: string[] = [];
  const buffers = new Map<string, AudioBuffer>();
  const audio = new HorseAudio();
  // The mixer still owns decoding. Native decoders take the input buffer.
  Object.assign(audio, {
    buffers,
    context: {
      state: 'running',
      decodeAudioData: async (data: ArrayBuffer) => {
        decoded.push(signature(new Uint8Array(data)));
        structuredClone(data, { transfer: [data] });
        return { duration: 30 };
      },
      createBuffer: (_channels: number, size: number) => ({
        getChannelData: () => new Float32Array(size),
      }),
      close: async () => {},
    },
  });
  const name = '__HOOF_SOUND_BANKS__';
  Reflect.set(globalThis, name, JSON.parse(rows));
  t.after(() => {
    audio.dispose();
    Reflect.deleteProperty(globalThis, name);
  });
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  for (const bank of [...media.banks, ...media.stunts, ...media.injuries])
    files.set('/' + bank.fileName, Uint8Array.from(bank.source));
  const blocked = new Map<
    string,
    (signal?: AbortSignal | null) => Promise<Response>
  >();
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options?: RequestInit) => {
      requests.push(url);
      const wait = blocked.get(url);
      if (wait) return wait(options?.signal);
      return new Response(
        files.get(url) ?? Uint8Array.from(readFileSync('public' + url)),
      );
    },
  );
  const start = (progress?: (p: number) => void, signal?: AbortSignal) =>
    audio.prepareLevel('farm', false, progress, signal, undefined, quick);
  return { audio, requests, decoded, files, buffers, blocked, start };
}
