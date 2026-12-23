import { brakeAt } from '@/lib/game/catalogue/encores/banking';
import { signature } from '@/lib/game/equipment/second';
import { JUMP_MISSES } from '@/lib/game/catalogue/jump-miss';
import { bankPads } from './in-field/bank-pads';
import { air } from './flight-pads';
import { pad, type PadState } from './pad';
export type { PadState } from './pad';
import { vaultActive } from '@/lib/game/acts/vault';
import { CREW } from '@/lib/game/catalogue/crew';
import {
  nextRebound,
  stompReady,
  stompMeter,
  callDelay,
  callGap,
  RHYTHM,
} from '@/lib/game/catalogue/crash-show';
import { ariaWindow, biteCue } from '@/lib/game/catalogue/encores/aria';
import { polkaCue } from '@/lib/game/catalogue/encores/polka';
import { stitchCue } from '@/lib/game/catalogue/encores/surgery';
import { pinballCue } from '@/lib/game/catalogue/encores/pinball';
import { relicById } from '@/lib/game/content';
import {
  canQueueRun,
  canSaveJump,
  jumpTarget,
  type GameState,
} from '@/lib/game/simulation';
import type { CrashFrame } from '@/lib/game/crash/frame';

function jumpHint(
  ready: boolean,
  gate: ReturnType<typeof jumpTarget>,
  taps: number,
) {
  if (ready) return 'NOW!';
  if (!gate.guided)
    return gate.center >= gate.end ? 'Hold RUN for speed' : 'Aim for gold';
  return taps ? 'Let it rip!' : 'Run for power';
}

function runup(game: GameState, assisted: boolean) {
  if (canSaveJump(game))
    return {
      primary: pad('run', 'RUN', 'Save it!', true),
      secondary: pad('jump', 'JUMP', 'In the air', false, true),
    };
  const active = game.phase === 'runup';
  const jump = jumpTarget(game);
  const ready = active && jump.ready;
  const distance = jump.start - game.x;
  const press = assisted ? 'Hold to gallop' : 'Tap to gallop';
  const primary = pad(
    'run',
    'RUN',
    press,
    active && !!game.firstRun,
    !active && !canQueueRun(game),
  );
  const secondary = pad(
    'jump',
    'JUMP',
    jumpHint(ready, jump, game.taps),
    ready,
    !active,
  );
  if (active && !jump.guided)
    secondary.fill = Math.max(0, Math.min(1, 1 - distance / 400));
  return { primary, secondary };
}

function stompPad(w: CrashFrame) {
  const {
    charge: { apex, points, timing },
    rising,
    soon,
  } = stompMeter(w);
  const offer = apex ? 'Now!' : soon ? 'Soon' : rising ? 'Peak' : 'Finish';
  const state = pad(
    'kick',
    'STOMP',
    offer + ' +' + points,
    apex || (!rising && w.focusY >= -140),
  );
  state.fill = timing;
  return state;
}

function finalePad(w: CrashFrame) {
  if (!w.show) return pad('pulse', 'BOUNCE', 'All done', false, true);
  if (stompReady(w)) return stompPad(w);
  if (w.show.stomp) {
    const award = w.show.stomp.strike;
    return pad(
      'kick',
      'STOMP',
      award ? '+' + award.points : 'Incoming!',
      false,
      true,
    );
  }
  const ability = w.abilityReady ? 'Use ability first' : 'Stand by';
  const detail = w.show.waiting.length ? 'Call crew first' : ability;
  return pad('kick', 'STOMP', detail, false, true);
}

function reboundPad(w: CrashFrame) {
  const beat = w.show && nextRebound(w.show, w.time);
  if (!beat) return finalePad(w);
  const hot = beat.open && beat.ready;
  const detail = hot
    ? 'NOW!'
    : beat.earlyCount > 0
      ? 'Wait for green'
      : 'Tap on green';
  const label = stitchCue(w.show?.surgery, beat.index, w.time) ?? 'BOUNCE';
  const state = pad('pulse', label, detail, hot, !beat.ready);
  if (biteCue(w, beat)) state.detail = hot ? 'For teeth!' : 'Teeth on green';
  state.fill = Math.min(1, Math.max(0, 1 - beat.until / RHYTHM.gap));
  return state;
}

function prizeCue(state: PadState, w: CrashFrame, gentle: boolean) {
  const eye = w.eye;
  if (!eye || eye.snapped !== undefined || w.carnage?.grab) return;
  const name = gentle ? 'ball' : 'eye';
  state.detail =
    eye.winds < 2
      ? 'Wind ' + name + ' ' + (eye.winds + 1) + '/3'
      : 'Fling ' + name + '!';
  state.hot = eye.winds === 2 && !state.disabled;
}

function kickPad(w: CrashFrame, gentle: boolean) {
  if (!w.kicks) return reboundPad(w);
  const grab = w.carnage?.grab;
  const parked = grab?.queued.filter((p) => p === 'primary').length ?? 0;
  const left = w.kicks - parked;
  const detail = parked ? parked + ' queued' : left + ' left';
  const age = w.kickAge ?? 1;
  const locked = !grab && age <= 0.35;
  const state = pad('kick', 'KICK', detail, false, !left || locked);
  if (locked) state.fill = age / 0.35;
  prizeCue(state, w, gentle);
  return state;
}

function abilityPad(game: GameState, w: CrashFrame) {
  const queued = !!w.carnage?.grab?.queued.includes('secondary');
  const name = relicById(game.ability).name.toUpperCase();
  const pass = w.show?.waiting[0];
  if (w.abilityReady)
    return pad(
      'special',
      name,
      queued ? 'Queued' : 'Use ability',
      !queued,
      queued,
    );
  if (!pass || !w.show) {
    const canEarn =
      w.show && w.show.volunteers < 2 && !!nextRebound(w.show, w.time);
    return pad(
      'special',
      'CALL CREW',
      canEarn ? 'Perfect bounce' : 'Off duty',
      false,
      true,
    );
  }
  const remaining = callDelay(w.show, w.time, w.abilityAge);
  const detail = pass.stampede
    ? 'Stampede!'
    : w.show.waiting.length + ' on call';
  const next = pad(
    'special',
    'CALL ' + CREW[pass.friend].name.toUpperCase(),
    detail,
    remaining <= 0,
    remaining > 0,
  );
  next.friend = pass.friend;
  if (remaining > 0) next.fill = 1 - remaining / callGap(w.show);
  return next;
}

function flipper(w: CrashFrame, next: PadState) {
  const cue = pinballCue(w.show?.pinball, w.time);
  if (!cue || polkaCue(w)) return next;
  const shot = cue.shot;
  if (!next.disabled) {
    const detail = shot ? 'Flip +' + shot.points : 'Flip on green';
    return { ...next, detail, hot: !!shot };
  }
  if (!shot) return pad('pulse', 'FLIP', 'Gold tip ×3', false, true);
  const trick = shot.banks === 2 ? 'Double' : shot.banks ? 'Bank' : 'Pot';
  return pad('pulse', 'FLIP', trick + ' +' + shot.points, true);
}

function responsePad(game: GameState, w: CrashFrame) {
  const next = abilityPad(game, w);
  if (w.show?.pinball) return flipper(w, next);
  const cue = ariaWindow(w.show?.duet, w.time);
  if (!cue) return next;
  if (next.disabled)
    return pad(
      'honk',
      'HONK BACK',
      cue.open ? 'NOW!' : 'Wait for green',
      cue.open,
    );
  return {
    ...next,
    detail: cue.open ? 'Also honk!' : 'Honk on green',
    hot: cue.open,
  };
}

function dancePads(w: CrashFrame, primary: PadState, secondary: PadState) {
  if (
    w.kicks &&
    w.time < RHYTHM.first &&
    secondary.friend &&
    w.show?.polka !== undefined
  ) {
    secondary.hot = false;
    secondary.detail = 'After kicks';
    return;
  }
  const cue = polkaCue(w);
  if (!cue) return;
  primary.label = 'BOUNCE';
  const right = cue.move === 'call';
  const next = right ? secondary : primary;
  const other = right ? primary : secondary;
  next.hot = cue.now;
  next.detail = cue.step + (cue.now ? ' · Now!' : ' · Ready');
  if (cue.step === 1) {
    other.hot = false;
    other.detail = '2 · Wait';
  }
}

function livePads(game: GameState, assisted: boolean, gentle: boolean) {
  if (vaultActive(game))
    return {
      primary: pad('buck', 'BUCK', 'Kick for speed'),
      secondary: pad('bite', 'BITE', 'Chomp for lift'),
    };
  if (game.phase === 'flight') return air(game);
  if (game.phase === 'landing' && game.wreck) {
    if (game.jumpMiss)
      return {
        primary: pad(
          'pulse',
          JUMP_MISSES[game.jumpMiss].winner,
          '1',
          false,
          true,
        ),
        secondary: pad('jump', 'Pony', '0', false, true),
      };
    if (game.wreck.show?.bank)
      return bankPads(
        game.wreck.show.bank,
        game.wreck.time,
        signature(game),
        !!game.wreck.show.antics &&
          !game.wreck.show.stomp &&
          !game.wreck.settled,
        gentle,
      );
    const primary = kickPad(game.wreck, gentle);
    const secondary = responsePad(game, game.wreck);
    dancePads(game.wreck, primary, secondary);
    return { primary, secondary };
  }
  return runup(game, assisted);
}

/** Surface real cooldowns and queued actions without any local wall clock. */
export function controlPair(
  game: GameState,
  assisted: boolean,
  gentle = false,
) {
  const pair = livePads(game, assisted, gentle);
  if (game.paused) {
    for (const side of [pair.primary, pair.secondary]) {
      side.disabled = true;
      side.hot = false;
    }
  }
  return pair;
}

/** The post-match strip replaces both touch controls at the curtain. */
export function automaticFinish(game: GameState) {
  const wreck = game.wreck;
  if (wreck?.show?.antics) return !!wreck.show.stomp || !!wreck.settled;
  return (
    !!wreck &&
    (game.contentVersion ?? 0) >= 9 &&
    wreck.time >= brakeAt(wreck.show?.bank)
  );
}
