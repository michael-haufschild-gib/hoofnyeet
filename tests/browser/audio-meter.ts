import type { Page } from '@playwright/test';
import type { HorseAudio } from '../../lib/game/audio';

type Mix = { musicGain: GainNode; effectGain: GainNode };

/** Silent browser fixtures leave speakers disconnected. Chrome and WebKit
 * can skip the entire silent branch and report stale AudioParam values.
 * Drive both gates into a private stream for a few rendering quanta. */
export function soundLevels(page: Page) {
  return page.evaluateHandle(() => async (audio: HorseAudio) => {
    const context = audio.context!;
    const { musicGain, effectGain } = audio as unknown as Mix;
    const sink = context.createMediaStreamDestination();
    const signal = context.createConstantSource();
    signal.offset.value = 0.01;
    for (const bus of [musicGain, effectGain]) {
      signal.connect(bus);
      bus.connect(sink);
    }
    try {
      await new Promise<void>((resolve) => {
        signal.onended = () => resolve();
        signal.start();
        signal.stop(context.currentTime + 0.05);
      });
      return [musicGain.gain.value, effectGain.gain.value];
    } finally {
      signal.disconnect();
      musicGain.disconnect(sink);
      effectGain.disconnect(sink);
      for (const track of sink.stream.getTracks()) track.stop();
    }
  });
}
