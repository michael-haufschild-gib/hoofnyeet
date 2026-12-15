import type { WorldId } from '../content';
import { master, MUSIC_HZ, note } from './instruments';
import { allocateScore, writeScore, type Score } from './score';

/** Split preparation into bounded batches and give the browser a chance
 * to paint the loader. No timer participates in playback. */
export function audioTurn() {
  return new Promise<void>((resume) => setTimeout(resume, 0));
}

type Bank = { ready: true; buffers: Score<AudioBuffer> } | { ready: false };

function bank(context: AudioContext): Bank {
  try {
    const buffers = allocateScore((n) => context.createBuffer(1, n, MUSIC_HZ));
    return { ready: true, buffers };
  } catch (error) {
    // The loader can fall back to a single bundled course recording.
    if (error instanceof RangeError || error instanceof DOMException)
      return { ready: false };
    throw error;
  }
}

/** A single course in preparation or ready for playback. Write directly
 * to the native channels, and release a superseded course between batches. */
export class Arrangement {
  readonly pending: Promise<void>;
  score?: Score<AudioBuffer>;
  private cancelled = false;

  readonly world: WorldId;

  constructor(context: AudioContext, world: WorldId) {
    this.world = world;
    this.pending = this.render(context);
  }

  cancel() {
    this.cancelled = true;
    this.score = undefined;
  }

  private async render(context: AudioContext) {
    await audioTurn();
    if (this.cancelled) return;
    const result = bank(context);
    if (!result.ready) return;
    const { band, hook, crowd, failure } = result.buffers;
    const score = writeScore(this.world, {
      band: band.getChannelData(0),
      hook: hook.getChannelData(0),
      crowd: crowd.getChannelData(0),
      failure: failure.getChannelData(0),
    });
    let groups = 0;
    while (!score.next().done) {
      if (++groups % 2 === 0) await audioTurn();
      if (this.cancelled) return;
    }
    this.score = result.buffers;
  }
}

/** A double pluck in G, shared by all title taps. Play it at different
 * speeds to let the player's tapping fill in a pentatonic tune. */
export function titlePluck(context: AudioContext) {
  const buffer = context.createBuffer(1, Math.round(0.34 * MUSIC_HZ), MUSIC_HZ);
  const pcm = buffer.getChannelData(0);
  note(pcm, 'banjo', 0, 0.29, 67, 0.8);
  note(pcm, 'marimba', 0.058, 0.28, 79, 0.47);
  master(pcm, 0.145, 0.55);
  return buffer;
}
