import type { WorldId } from '../content';
import { arrivals } from '../data/fourth';
import { loadStep } from '../load-step';
import { master, MUSIC_HZ, note } from './instruments';
import type { Score } from './score';

/** Split preparation into bounded batches and give the browser a chance
 * to paint the loader. No timer participates in playback. */
export function audioTurn() {
  return new Promise<void>((resume) => setTimeout(resume, 0));
}

type Bank = { ready: true; buffers: Score<AudioBuffer> } | { ready: false };

type Scorebook = Pick<typeof import('./score'), 'allocateScore' | 'writeScore'>;

async function players(world: WorldId): Promise<Scorebook> {
  if (arrivals.some(({ id }) => id === world)) return import('./score');
  const { allocateScore, playMeasures } = await import('./house/notation');
  return { allocateScore, writeScore: playMeasures };
}

type Booking =
  | { source: 'players'; book: Scorebook }
  | { source: 'recording'; cause: unknown };

// A failed or stalled import can still use the course recording. Keep
// this recovery at the I/O boundary so errors in a tune still surface.
async function scorebook(
  world: WorldId,
  signal: AbortSignal,
): Promise<Booking> {
  try {
    const book = await loadStep('Scorebook', () => players(world), signal);
    return { source: 'players', book };
  } catch (cause) {
    return { source: 'recording', cause };
  }
}

function bank(context: BaseAudioContext, { allocateScore }: Scorebook): Bank {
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
  private readonly request = new AbortController();

  readonly world: WorldId;

  constructor(context: BaseAudioContext, world: WorldId) {
    this.world = world;
    this.pending = this.render(context);
  }

  cancel() {
    this.request.abort();
    this.score = undefined;
  }

  private async render(context: BaseAudioContext) {
    const { signal } = this.request;
    const [booking] = await Promise.all([
      scorebook(this.world, signal),
      audioTurn(),
    ]);
    if (signal.aborted || booking.source === 'recording') return;
    const { book } = booking;
    const result = bank(context, book);
    if (!result.ready) return;
    const { band, hook, crowd, failure } = result.buffers;
    const score = book.writeScore(this.world, {
      band: band.getChannelData(0),
      hook: hook.getChannelData(0),
      crowd: crowd.getChannelData(0),
      failure: failure.getChannelData(0),
    });
    let groups = 0;
    while (!score.next().done) {
      if (++groups % 2 === 0) await audioTurn();
      if (signal.aborted) return;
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
