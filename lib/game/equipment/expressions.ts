import type { GameState } from '../game-state';
import { lastBoost } from '../catalogue/encores/banking';
import type { CrashFrame } from '../catalogue/wreck';

/** Cel order matches the face sheet. All six still wear the same helmet. */
export const EXPRESSIONS = [
  'wailFace',
  'grinFace',
  'shadesFace',
  'skullFace',
  'springFace',
  'singedFace',
] as const;

type Mood = (typeof EXPRESSIONS)[number];

function punchline(w: CrashFrame, gentle: boolean): Mood {
  const hit = w.show?.lastTap;
  if (!hit || w.time - hit.at > 0.92) return gentle ? 'grinFace' : 'singedFace';
  if (w.time - hit.at < 0.23) return 'wailFace';
  if (gentle) return hit.index % 2 ? 'shadesFace' : 'grinFace';
  return hit.index % 2 ? 'skullFace' : 'springFace';
}

function afterburn(chain: number, gentle: boolean): Mood {
  if (chain >= 3) return 'shadesFace';
  if (gentle) return 'grinFace';
  return chain === 2 ? 'springFace' : 'wailFace';
}

/** A held chain gets a different expression to a quick jab, including
 * through a rewind where the active boost is no longer the last input. */
export function crashFace(w: CrashFrame, gentle: boolean): Mood | undefined {
  const { show, time } = w;
  if (!show?.bank?.untimed) return;
  if (show.stomp)
    return show.stomp.strike && !gentle ? 'skullFace' : 'wailFace';
  const boost = lastBoost(show.bank);
  if (boost && time - boost.at < 0.79) return afterburn(boost.chain, gentle);
  return recovery(w, gentle);
}

function recovery(w: CrashFrame, gentle: boolean): Mood {
  const time = w.time;
  if (time < 0.5) return 'grinFace';
  if (time < 1.02) return gentle ? 'wailFace' : 'springFace';
  return punchline(w, gentle);
}

/** Crossings take precedence. The flapping tongue only comes out when
 * there isn't a clean catch to celebrate. */
export function flightFace(s: GameState): Mood | undefined {
  if ((s.contentVersion ?? 0) < 9) return;
  if (s.phase === 'compression') return 'grinFace';
  if (s.phase !== 'flight') return;
  return passengerFace(s);
}

function passengerFace(s: GameState): Mood | undefined {
  const pass = s.crew?.last;
  if (pass && s.phaseTime - pass.at < 0.58 && pass.points)
    return pass.perfect ? 'shadesFace' : 'grinFace';
  if (s.flapPose > 0.05 || s.vy > 132) return 'wailFace';
  if (s.flipActive && s.flipProgress < 0.64) return 'grinFace';
  return;
}
