import {
  drainOutput,
  holdTails,
  RELEASE,
  renderAhead,
  resumeOutput,
} from './envelope';
import { createContext, release } from './graph';

/** Keep a frame of real samples downstream so the output can fade when
 * the browser silences or removes the source before delivering its event. */
export async function mediaBuffer(
  context: BaseAudioContext,
): Promise<AudioNode> {
  const seconds = 2 * RELEASE + renderAhead(context);
  function nativeDelay() {
    const delay = context.createDelay();
    delay.delayTime.value = seconds;
    return delay;
  }
  if (!context.audioWorklet) return nativeDelay();
  try {
    await context.audioWorklet.addModule(
      new URL('./media-seam.js', import.meta.url),
    );
    return new AudioWorkletNode(context, 'media-seam', {
      outputChannelCount: [2],
      processorOptions: {
        delay: Math.round(seconds * context.sampleRate),
        fade: Math.round(RELEASE * context.sampleRate),
      },
    });
  } catch {
    // Older engines and restrictive hosts still get the transport fades.
    return nativeDelay();
  }
}

function route(media: HTMLMediaElement, context: AudioContext) {
  const gate = context.createGain();
  gate.gain.value = 0;
  gate.connect(context.destination);
  const source = context.createMediaElementSource(media);
  const ready = mediaBuffer(context).then((node) => {
    if (context.state === 'closed') return;
    node.connect(gate);
    source.connect(node);
  });
  return { gate, ready };
}

class MediaGate {
  private clock: AudioContext | null = null;
  private output?: ReturnType<typeof route>;
  private quiet?: Promise<void>;
  private readonly media: HTMLMediaElement;

  constructor(media: HTMLMediaElement) {
    this.media = media;
  }

  private async listen() {
    const media = this.media;
    const context = (this.clock ??= createContext());
    if (!context) return;
    if (!this.output && context.state !== 'running') {
      try {
        await context.resume();
      } catch (error) {
        if (this.clock === context) throw error;
        return;
      }
    }
    if (this.clock !== context || media.paused || media.seeking) return;
    const { gate, ready } = (this.output ??= route(media, context));
    this.quiet = undefined;
    holdTails(context, true);
    await Promise.all([ready, resumeOutput(context, gate, true)]);
  }

  play = () => {
    if (this.media.paused || this.media.seeking) return;
    void this.listen().catch(() => {
      // Preserve native playback if this browser can't route a media source.
      if (this.output) this.media.pause();
      else this.dispose();
    });
  };

  pause = () => {
    const context = this.clock;
    if (!context || this.quiet) return;
    if (!this.output) {
      this.clock = null;
      release(context);
      return;
    }
    const done = (this.quiet = drainOutput(context, this.output.gate, true));
    void done.then(() => {
      if (this.clock !== context || this.quiet !== done) return;
      void context.suspend().catch(() => {
        // The gain is already zero. A later play can reuse the device.
        if (context.state === 'closed') this.dispose();
      });
    });
  };

  dispose = () => {
    const { media } = this;
    media.removeEventListener('play', this.play);
    media.removeEventListener('pause', this.pause);
    media.removeEventListener('seeking', this.pause);
    media.removeEventListener('seeked', this.play);
    this.pause();
    const clock = this.clock;
    this.clock = null;
    if (this.quiet) void this.quiet.then(() => release(clock));
    else release(clock);
  };
}

/** Fade native playback on pause, seek and removal. A preview that never
 * plays never opens a device. Bind the source only after audio is allowed. */
export function guardMedia(media: HTMLMediaElement) {
  const gate = new MediaGate(media);
  media.addEventListener('play', gate.play);
  media.addEventListener('pause', gate.pause);
  media.addEventListener('seeking', gate.pause);
  media.addEventListener('seeked', gate.play);
  return gate.dispose;
}
