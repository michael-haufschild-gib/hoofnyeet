import { createHash } from 'node:crypto';
import { landingOnly, landingQueue } from '../../lib/game/audio/mix/landing';
import { wipeouts, injuryBank } from '../../lib/game/crash/injury/catalogue';
import { voices } from '../../lib/game/special/bank';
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
  const launch = shared.filter((id) => !landingOnly(id));
  const impact = landingQueue(shared);
  return [opening, ...split(launch, 3), ...split(impact, 2)].map((ids) =>
    pack(tracks, ids),
  );
}

function split(files: readonly AudioId[], count: number) {
  return Array.from({ length: count }, (_, i) =>
    files.filter((_, n) => n % count === i),
  );
}

/** One optional download for the chosen injury, regardless of venue. */
export function injuryBanks(tracks: Map<string, Buffer>) {
  return wipeouts.map((id) => pack(tracks, injuryBank(id)));
}

/** Three local stunts travel together with each venue. Only the six
 * shared encores can play on every course. Keeping the two banks
 * independent lets the next venue reuse the first round's cast. */
export function stuntBanks(tracks: Map<string, Buffer>) {
  const local = [...voices];
  const encore = local.splice(54, 6);
  const banks = [pack(tracks, encore)];
  for (let i = 0; i < local.length; i += 3)
    banks.push(pack(tracks, local.slice(i, i + 3)));
  return banks;
}
