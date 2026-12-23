import { phrasing, PROGRAMMES, type Soloist } from '../../acts/soloists';
import type { CrashShow } from '../crash-show';
import { soloCue } from './chorus';
import { ROLLOUT_RATE } from './link';

/** Seconds the words stay after the last note. */
const ECHO = 0.45;
/** Solver seconds from the entrance until the singer sinks again. */
const EXIT = 5.4;

interface Scene {
  wreck: {
    time: number;
    show?: Pick<CrashShow, 'curtain' | 'duet' | 'stomp'>;
  } | null;
  bill?: { soloist?: Soloist };
}

/** What the guest singer is saying right now, for as long as it can be read. */
export function recital({ wreck, bill }: Scene) {
  const show = wreck?.show;
  const id = bill?.soloist;
  if (!wreck || !id || show?.curtain === undefined) return;
  if (show.duet || show.stomp) return;
  const rise = show.curtain;
  const line = wreck.time < soloCue(rise, id, 2) ? 1 : 2;
  const cue = soloCue(rise, id, line);
  const { swallow, mouth } = phrasing(id, line);
  const words = swallow ? swallow + 0.1 : mouth.length / 25 + ECHO;
  const life = Math.min(words, (rise + EXIT - cue) / ROLLOUT_RATE);
  const age = (wreck.time - cue) / ROLLOUT_RATE;
  if (age < 0 || age >= life) return;
  return { id, text: PROGRAMMES[id].lines[line - 1] ?? '', age, life };
}
