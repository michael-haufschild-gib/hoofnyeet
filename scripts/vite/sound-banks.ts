import { createHash } from 'node:crypto';
import {
  sharedRecordings,
  type AudioId,
} from '../../lib/game/catalogue/audio-assets';

function pack(tracks: Map<string, Buffer>, cues: readonly AudioId[]) {
  const clips = cues.map((id) => {
    const data = tracks.get('/audio/' + id + '.mp3');
    if (!data) throw new Error('Missing recording for ' + id);
    return { id, data };
  });
  const source = Buffer.concat(clips.map(({ data }) => data));
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  return {
    fileName: 'assets/effects-' + hash + '.bin',
    lengths: clips.map(({ id, data }) => [id, data.length] as const),
    source,
  };
}

/** One small opening bank. Spread the remaining cues across the five
 * download slots that run alongside the song, in playback priority order.
 * Leave optional effects and alternative verdicts as individual samples. */
export function soundBanks(tracks: Map<string, Buffer>) {
  const { opening, shared } = sharedRecordings();
  const lanes = opening.length - 1;
  return [
    opening,
    ...Array.from({ length: lanes }, (_, i) =>
      shared.filter((_, n) => n % lanes === i),
    ),
  ].map((ids) => pack(tracks, ids));
}
