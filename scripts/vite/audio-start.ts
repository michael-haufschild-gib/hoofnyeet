import type { Plugin } from 'vite';
import { primeAudioOutput } from '../../lib/game/audio/prime-output';

// An occupied or unavailable store means the controller should check saved
// Mute first. Never open or parse the save here.
function freshVisit() {
  let empty: boolean;
  try {
    empty = window.localStorage.length === 0;
  } catch {
    empty = false;
  }
  return empty;
}

/** Let a fresh install start the media service alongside the title files.
 * The controller also has the same function if inline scripts are blocked. */
export function audioStart(): Plugin {
  return {
    name: 'title-audio',
    transformIndexHtml: {
      // Place before the generated stylesheet so its download can't delay
      // the probe. The viewport and character set still come first.
      order: 'pre',
      handler() {
        return [
          {
            tag: 'script',
            injectTo: 'head',
            children: `(${primeAudioOutput.toString()})(${freshVisit.toString()})`,
          },
        ];
      },
    },
  };
}
