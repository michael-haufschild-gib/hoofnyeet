/** Long enough to release a hot voice inside a single 60 Hz frame. */
export const RELEASE = 0.008;

/** Two render blocks, also needed while a frozen source is being wired. */
export function renderAhead(context: BaseAudioContext) {
  return 256 / context.sampleRate;
}

/** The audio thread can run two render blocks ahead of currentTime.
 * Schedule together on the next safe sample, including any stop marker.
 * Frozen and offline clocks don't need a head start. */
export function audioTime(context: AudioContext) {
  const ahead = context.state === 'running' ? renderAhead(context) : 0;
  return context.currentTime + ahead;
}

/** Targets start at the actual rendered level. Reversing a linear ramp
 * would erase its endpoint and rewrite audio between now and the turn.
 * Tighten the decay as it approaches silence, then pin the exact endpoint.
 * Peak slope stays below 2.2 / seconds. Residual before the pin < 0.00004. */
export function fadeTo(
  gain: AudioParam,
  now: number,
  level: number,
  seconds = RELEASE,
) {
  const end = now + seconds;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(level, now, seconds / 2.1);
  gain.setTargetAtTime(level, now + 0.48 * seconds, seconds / 5.8);
  gain.setTargetAtTime(level, now + 0.82 * seconds, seconds / 40);
  gain.setValueAtTime(level, end);
  return end;
}

/** A fallback note can be stolen halfway down its exponential tail. A
 * target survives cancellation of the endpoint without reviving the peak. */
export function toneEnvelope(
  gain: AudioParam,
  at: number,
  duration: number,
  volume: number,
) {
  const end = at + duration;
  const decay = end - Math.min(RELEASE, duration / 2);
  const attack = Math.min(0.002, duration / 4);
  gain.value = 0;
  const peak = fadeTo(gain, at, volume, attack);
  const floor = Math.min(0.001, volume);
  if (volume > floor)
    gain.setTargetAtTime(0, peak, (decay - peak) / Math.log(volume / floor));
  gain.setValueAtTime(floor, decay);
  gain.linearRampToValueAtTime(0, end);
  return end;
}

/** Only shorten an existing release. A replacement in the same
 * rendering quantum can cancel before the first sample is played. */
export function releaseSource(
  source: AudioScheduledSourceNode,
  gain: AudioParam,
  started: number,
  now: number,
  end: number,
  seconds = RELEASE,
) {
  const pending = now <= started;
  const stop = pending ? started : now + seconds;
  if (stop >= end) return end;
  if (!pending) fadeTo(gain, now, 0, seconds);
  source.stop(stop);
  return stop;
}

function taper(pcm: Float32Array, length: number, from: number, step: number) {
  const count = Math.min(Math.ceil(pcm.length / 2), length);
  for (let i = 0; i < count; i++) {
    const p = i / length;
    const index = from + step * i;
    pcm[index] = (pcm[index] ?? 0) * p * p * (3 - 2 * p);
  }
}

/** Fade a single take to zero before summing it into a channel. */
export function fadeTail(
  pcm: Float32Array,
  sampleRate: number,
  tail = RELEASE,
) {
  taper(pcm, Math.ceil(tail * sampleRate), pcm.length - 1, -1);
  return pcm;
}

// Only the mono/stereo Lavc prints produced by scripts/audio/print.mjs
// have this Info layout. Unknown files still get the normal buffer fades.
function printHeader(view: DataView) {
  if (view.byteLength < 10 || view.getUint32(0) !== 0x49443304) return;
  // The shipped ID3v2.4 tags use a single byte for their length.
  const frame = 10 + view.getUint8(9);
  if (frame + 4 > view.byteLength || view.getUint32(6) !== frame - 10) return;
  const header = view.getUint16(frame);
  if (header !== 0xfffb && header !== 0xfff3) return;
  const half = header === 0xfff3;
  const mono = view.getUint8(frame + 3) >>> 6 === 3;
  const info = frame + (half ? 13 : mono ? 21 : 36);
  return { frame, info, half };
}

/** Capture encoder delay and padding before decodeAudioData takes the bytes.
 * Both 44.1 and 22.05 kHz prints have the same packet duration. */
export function cueBounds(
  data: ArrayBuffer,
  take?: { checksums: number; end: number },
) {
  const view = new DataView(data);
  const head = printHeader(view);
  if (!head) return;
  const { frame, info, half } = head;
  if (
    info + 144 > view.byteLength ||
    (view.getUint8(frame + 2) & 0x0c) !== 0 ||
    view.getUint32(info) !== 0x496e666f || // Info
    view.getUint32(info + 4) !== 15 ||
    view.getUint32(info + 12) !== data.byteLength - frame ||
    view.getUint32(info + 120) !== 0x4c617663 // Lavc
  )
    return;
  const rate = half ? 22050 : 44100;
  const duration = (view.getUint32(info + 8) * 1152) / 44100;
  const start = (view.getUint16(info + 141) >>> 4) / rate;
  const end = duration - (view.getUint16(info + 142) & 0xfff) / rate;
  // Match both Lavc checksums (audio and tag) so a replacement keeps its tail.
  const cut =
    take &&
    info + 156 <= view.byteLength &&
    view.getUint32(info + 152) === take.checksums
      ? take.end
      : undefined;
  return end > start ? { duration, start, end, cut } : undefined;
}

/** MP3 decoders can expose a loud first or last sample. Shape just those
 * two edges once, leaving the hit intact at every pitch. */
export function softenEdges(
  buffer: AudioBuffer,
  tail = RELEASE,
  bounds?: ReturnType<typeof cueBounds>,
) {
  const attack = Math.ceil(0.001 * buffer.sampleRate);
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    let pcm = buffer.getChannelData(i);
    // WebKit can leave both ends padded. Silence the decoder ringing
    // outside the take without shifting any authored cue or hoof offset.
    if (
      bounds &&
      Math.abs(pcm.length - bounds.duration * buffer.sampleRate) < 2
    ) {
      const first = Math.round(bounds.start * buffer.sampleRate);
      const end = Math.round(bounds.end * buffer.sampleRate);
      pcm.fill(0, 0, first);
      pcm.fill(0, end);
      pcm = pcm.subarray(first, end);
    }
    if (
      bounds?.cut &&
      Math.abs(pcm.length - (bounds.end - bounds.start) * buffer.sampleRate) < 2
    ) {
      const end = Math.round(bounds.cut * buffer.sampleRate);
      pcm.fill(0, end);
      pcm = pcm.subarray(0, end);
    }
    taper(pcm, attack, 0, 1);
    fadeTail(pcm, buffer.sampleRate, tail);
  }
}

// Each player has its own context. While suspended neither voice releases
// nor the compressor lookahead and oversampling filters can advance.
const cleanAt = new WeakMap<AudioContext, number>();

/** Keep the old mix behind the closed gate after a change to a paused
 * scene. An ordinary pause preserves the tails for a seamless resume. */
export function holdTails(context: AudioContext | null, paused: boolean) {
  if (!context || (!paused && context.state === 'running')) return;
  // Preserve at least 16 ms downstream. At low sample rates the 2×
  // waveshaper can still be draining 256 samples past the 6 ms lookahead.
  const drain = Math.max(0.016, 0.006 + renderAhead(context));
  cleanAt.set(context, audioTime(context) + RELEASE + drain);
}

/** Schedule the new sound after any frozen samples have cleared.
 * A shared downbeat stays aligned across all the music parts. */
export function onset(context: AudioContext, now = audioTime(context)) {
  return Math.max(now, cleanAt.get(context) ?? 0);
}

/** A suspended context is already silent. Its clock won't advance a
 * ramp until the next gesture, so set the new level under the closed gate. */
export function setBus(context: AudioContext, bus: GainNode, value: number) {
  const now = audioTime(context);
  if (context.state === 'running') fadeTo(bus.gain, now, value);
  else {
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(value, now);
  }
}

/** Reverse an interrupted pause at its current level. After an OS interruption,
 * reopen from silence even when a device stopped before the ramp finished. */
function openOutput(context: AudioContext, output: GainNode) {
  const now = audioTime(context);
  const gain = output.gain;
  const start = onset(context, now);
  // A rapid seek can still have its closing ramp in progress. Leave that
  // release intact. On a stopped device establish silence before resuming.
  if (context.state !== 'running') {
    gain.cancelScheduledValues(now);
    gain.value = 0;
  }
  fadeTo(gain, start, 1);
}

/** Request native playback during this gesture even when the previous
 * suspend is still pending. A running, open mix needs no new envelope. */
export function resumeOutput(
  context: AudioContext,
  output: GainNode | null,
  paused: boolean,
) {
  if (
    !paused &&
    context.state !== 'suspended' &&
    context.state !== 'interrupted'
  )
    return undefined;
  if (output) openOutput(context, output);
  return context.resume();
}

/** A disconnected source reports when the audio thread has played the
 * release. A JS timeout can fire while a device is still opening. Give a
 * recording one more audio packet of silence to carry the final samples. */
export function drainOutput(
  context: AudioContext,
  output: GainNode,
  recording: boolean,
) {
  const now = audioTime(context);
  if (context.state !== 'running') {
    setBus(context, output, 0);
    return Promise.resolve();
  }
  const end = fadeTo(output.gain, now, 0);
  const marker = context.createConstantSource?.() ?? context.createOscillator();
  return new Promise<void>((resolve) => {
    function done() {
      marker.onended = null;
      context.removeEventListener('statechange', interrupted);
      resolve();
    }
    function interrupted() {
      if (context.state !== 'running') done();
    }
    context.addEventListener('statechange', interrupted);
    marker.onended = done;
    marker.start(now);
    marker.stop(end + (recording ? 0.024 : 0));
  });
}
