/** A cold Chromium output service can block the first AudioContext for
 * hundreds of milliseconds. Start the media decoder asynchronously on the
 * title. This detached element never plays. The first gesture still owns
 * context creation and resume. Keep this function self-contained because
 * the HTML startup script also runs it before the application downloads. */
export function primeAudioOutput(eligible?: () => boolean) {
  if (
    typeof AudioContext !== 'function' ||
    !('sinkId' in AudioContext.prototype) ||
    document.hidden ||
    document.documentElement.dataset.audioProbe ||
    (eligible && !eligible())
  )
    return;
  document.documentElement.dataset.audioProbe = '1';
  const probe = document.createElement('audio');
  probe.muted = true;
  probe.preload = 'metadata';
  function release() {
    probe.onloadedmetadata = probe.onseeked = probe.onerror = null;
    probe.removeAttribute('src');
    probe.load();
  }
  probe.onseeked = probe.onerror = release;
  // Finish the metadata load before requesting a decode. This keeps
  // window.load independent of the audio service, even on cellular.
  probe.onloadedmetadata = () => {
    probe.currentTime = 0.5 / 22050;
  };
  // One zero-valued 16-bit mono PCM sample at 22.05 kHz, entirely local.
  probe.src =
    'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQIAAAAAAA==';
  probe.load();
}
