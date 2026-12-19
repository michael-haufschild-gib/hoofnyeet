import { bankCue, canBank } from '@/lib/game/catalogue/encores/banking';
import type { PlayInput } from '@/lib/game/session/model';
import { jumpTarget, type Action, type GameState } from '@/lib/game/simulation';
import {
  keyLabel,
  type Bindings,
  type KeyHint,
} from '@/lib/game/session/bindings';
import { air } from '../flight-pads';
import { fieldControls } from './commands';

/** Ask for one action on the last input device. Touch uses the two pads. */
export function promptWord(
  action: Action | undefined,
  save: Bindings,
  source: PlayInput = 'keyboard',
  { runway, pair }: KeyHint = {},
) {
  if (!action || source === 'touch') return;
  if (source === 'mouse')
    return action === 'primary' ? 'Click left' : 'Click right';
  return 'Press ' + keyLabel(save, action, { runway, words: true, pair });
}

function airborne(game: GameState): Action | undefined {
  const { primary, secondary } = air(game);
  if (primary.hot && !primary.disabled) return 'primary';
  if (secondary.hot && !secondary.disabled) return 'secondary';
  // A spare wing buys distance and adds style during a committed rotation.
  // Keep the lead-in to an airborne trick quiet until its target opens.
  if (primary.disabled || primary.icon !== 'flap' || primary.label === 'FLING')
    return;
  if (game.flipActive || (game.vy > 0 && !secondary.friend)) return 'primary';
  return;
}

function landed(s: GameState): Action | undefined {
  const w = s.wreck;
  if (!w || w.settled || w.show?.stomp) return;
  const bank = w.show?.bank;
  if (bank) {
    const cue = bankCue(bank, w.time);
    if (cue?.ready && cue.open) return 'primary';
    // Until the next bounce charges, offer a burst of speed.
    if (cue && cue.wait > 0.18 && canBank(bank, w.time)) return 'secondary';
    return;
  }
  return legacyAction(s);
}

function legacyAction(s: GameState): Action | undefined {
  const offer = fieldControls(s, false);
  if (offer?.right?.state === 'ready' && offer.right.order !== 2)
    return 'secondary';
  if (offer?.left?.state === 'ready') return 'primary';
  return;
}

/** The same live windows as the controls, with one timely command at a time. */
export function readyAction(game: GameState): Action | undefined {
  if (game.paused || game.failed) return;
  if (game.phase === 'landing') return landed(game);
  if (game.phase === 'flight') return airborne(game);
  if (game.phase !== 'runup') return;
  const jump = jumpTarget(game);
  if (jump.ready) return 'secondary';
  if (jump.start - game.x > game.speed * 0.58) return 'primary';
  return;
}
