import { vaultPulse } from '../acts/vault';
import { passengerTake } from '../crew/reactions';
import type { GameState } from '../game-state';
import { STOMP_WINDUP, type LastStomp } from '../catalogue/crash-show';
import { lastBoost } from '../catalogue/encores/banking';
import { PAW_TIME, tauntProgress } from '../catalogue/encores/runway';
import {
  impactWeight,
  type ContactLoad,
  type CarnageCue,
} from '../catalogue/escalation';
import type { CrashFrame } from '../catalogue/wreck';

// The wound is permanent. Each row can still stare, grit and howl.
const wounds = [
  ['bruisedFace', 'bruisedGrit', 'bruisedRoar'],
  ['peeledFace', 'peeledGrit', 'peeledRoar'],
  ['socketFace', 'socketGrit', 'socketRoar'],
  ['brainFace', 'brainGrit', 'brainRoar'],
] as const;

/** Cell order in the face sheet. The upper two rows also serve archived runs. */
export const EXPRESSIONS = [
  'wailFace',
  'grinFace',
  'shadesFace',
  'skullFace',
  'springFace',
  'singedFace',
  'clenchFace',
  'puffFace',
  'manicFace',
  'dizzyFace',
  'furyFace',
  'deadpanFace',
  ...wounds.flat(),
  'winkFace',
  'trumpetFace',
  'smittenFace',
  'aghastFace',
  'roarFace',
  'purseFace',
] as const;

type Mood = (typeof EXPRESSIONS)[number];

const injured = ['springFace', 'skullFace'] as const;
const unhurt = ['grinFace', 'shadesFace'] as const;
const mouth = { flap: 'furyFace', honk: 'puffFace', spit: 'wailFace' } as const;

function exhausted(w: CrashFrame, gentle: boolean, live: boolean): Mood {
  if (live && (gentle || w.settled)) return 'deadpanFace';
  return gentle ? 'grinFace' : 'singedFace';
}

function punchline(w: CrashFrame, gentle: boolean, live: boolean): Mood {
  const hit = w.show?.lastTap;
  if (!hit || w.time - hit.at > 0.92) return exhausted(w, gentle, live);
  if (live && w.time - hit.at < 0.31) return 'furyFace';
  if (w.time - hit.at < 0.23) return 'wailFace';
  const pair = gentle ? unhurt : injured;
  return hit.index % 2 ? pair[1] : pair[0];
}

function afterburn(chain: number, gentle: boolean, live: boolean): Mood {
  if (chain >= 3) return 'shadesFace';
  if (live) return chain === 2 ? 'furyFace' : 'manicFace';
  if (gentle) return 'grinFace';
  return chain === 2 ? 'springFace' : 'wailFace';
}

function stompFace(
  time: number,
  stomp: LastStomp,
  gentle: boolean,
  live: boolean,
): Mood {
  if (!live) return stomp.strike && !gentle ? 'skullFace' : 'wailFace';
  return time - stomp.at < STOMP_WINDUP ? 'deadpanFace' : 'furyFace';
}

function recovery(w: CrashFrame, gentle: boolean, live: boolean): Mood {
  if (live)
    return (
      bruise(w, gentle) ??
      (w.show?.lastTap ? punchline(w, gentle, true) : impact(w, gentle))
    );
  if (w.time < 0.5) return 'grinFace';
  if (w.time < 1.02) return gentle ? 'wailFace' : 'springFace';
  return punchline(w, gentle, live);
}

function grimace(grade: number, age: number, gentle: boolean): Mood {
  if (grade === 1) return age < 0.27 ? 'furyFace' : 'deadpanFace';
  if (grade === 2 && age < 0.3) return 'clenchFace';
  if (grade === 2) return gentle ? 'dizzyFace' : 'springFace';
  if (gentle) return 'wailFace';
  return age < 0.18 ? 'springFace' : 'skullFace';
}

// A loose hoof hitting a bale down the road is no longer the jaw's
// problem. Only the first impact propagates through the whole spine.
function bruise(w: CrashFrame, gentle: boolean) {
  if (w.time - (w.show?.lastTap?.at ?? -1) <= 0.56) return;
  const hit = jawHit(w, w.carnage?.cues ?? []);
  const c = hit?.contact;
  if (!hit || !c) return;
  const age = w.time - hit.at;
  if (!c.rig && age > 0.44) return;
  if (w.show?.rolling && !c.rig) return hardHit(c, gentle);
  // Earlier films have no running injury total and play the recorded grade.
  return grimace(
    w.carnage?.trauma === undefined ? c.grade : impactWeight(c),
    age,
    gentle,
  );
}

function hardHit(c: ContactLoad, gentle: boolean): Mood {
  return gentle || c.speed < 22 ? 'clenchFace' : 'wailFace';
}

// A passing scrape can move the cheek. Only a hard direct impact can
// interrupt the face. Hold one expression for the duration of the hit.
function cheekHit(w: CrashFrame, hit: CarnageCue) {
  const c = hit.contact;
  if (!c || hit.at > w.time) return false;
  if (c.rig) return true;
  if (hit.bodyId !== w.headId) return false;
  if (!w.show?.rolling || c.boot) return true;
  return c.speed >= 15 && w.time - hit.at <= 0.23;
}

function jawHit(w: CrashFrame, cues: CarnageCue[]) {
  for (let i = cues.length - 1; i >= 0; i--) {
    const hit = cues[i];
    if (!hit || w.time - hit.at >= 0.89) break;
    if (cheekHit(w, hit)) return hit;
  }
  return;
}

function impact(w: CrashFrame, gentle: boolean): Mood {
  if (w.time < 0.3) return 'clenchFace';
  if (w.time < 0.92 && !gentle) return 'springFace';
  if (w.time < 1.52) return 'dizzyFace';
  return exhausted(w, gentle, true);
}

function slap(w: CrashFrame): Mood | undefined {
  const a = w.show?.antics;
  if (!a) return;
  const punch = w.time - a.punchAt;
  const fart = w.time - a.gasAt;
  if (punch >= 0 && punch < 0.31 && punch < fart) return 'clenchFace';
  if (fart >= 0 && fart < 0.36) return 'puffFace';
  return;
}

function scar(damage: number) {
  if (damage >= 55) return wounds[3];
  if (damage >= 34) return wounds[2];
  return damage >= 14 ? wounds[1] : wounds[0];
}

// The glove closes the jaw, the exhaust blows it wide open. Include
// only distinct swings in the damage, never the repeat taps in a swing.
/** Share the live jaw timing with the alternate damage sheets. */
export function flinchPose(w: CrashFrame) {
  const { time, show } = w;
  if (show?.stomp) return time - show.stomp.at < STOMP_WINDUP * 0.54 ? 0 : 2;
  const shot = slap(w);
  if (shot) return shot === 'clenchFace' ? 1 : 2;
  return jetOrBounce(w);
}

function jetOrBounce(w: CrashFrame) {
  const { time, show } = w;
  const burn = show?.bank && lastBoost(show.bank);
  const tap = show?.lastTap?.at ?? -1;
  if (burn && burn.at >= tap && time - burn.at < 0.72)
    return time - burn.at < 0.122 ? 1 : 2;
  if (time - tap < 0.56) return time - tap < 0.2 ? 1 : 2;
  return flinch(w);
}

function flinch(w: CrashFrame) {
  const hit = jawHit(w, w.carnage?.cues ?? []);
  if (!hit?.contact) return 0;
  const weight = impactWeight(hit.contact);
  const age = w.time - hit.at;
  if (w.show?.rolling && !hit.contact.rig) return weight === 3 ? 2 : 1;
  return gradeFlinch(weight, age);
}

function gradeFlinch(weight: number, age: number) {
  if (age > 0.22 + weight * 0.06) return 0;
  if (weight === 3) return age < 0.15 ? 2 : 1;
  return weight === 2 ? 1 : 0;
}

/** A fresh bounce can interrupt a burning boost. Sample both receipts
 * from the recorded crash clock so a rewind restores the exact reaction. */
export function crashFace(
  w: CrashFrame,
  gentle: boolean,
  version = 9,
): Mood | undefined {
  const live = version >= 10;
  if (live && w.show?.stomp?.strike) return;
  const damage = w.carnage?.trauma;
  if (live && damage && !gentle)
    return scar(damage + (w.show?.antics?.punches ?? 0))[flinchPose(w)];
  return cleanFace(w, gentle, live);
}

function cleanFace(w: CrashFrame, gentle: boolean, live: boolean) {
  const { show, time } = w;
  if (!show?.bank?.untimed) return;
  if (show.stomp) return stompFace(time, show.stomp, gentle, live);
  const reaction = slap(w);
  if (reaction) return reaction;
  const boost = lastBoost(show.bank);
  const since = live ? (show.lastTap?.at ?? -1) : -1;
  if (boost && boost.at >= since && time - boost.at < 0.79)
    return afterburn(boost.chain, gentle, live);
  return recovery(w, gentle, live);
}

function impatient(time: number): Mood {
  const t = tauntProgress(time);
  if (t !== undefined && t >= 0.08)
    return t < 0.7 ? 'shadesFace' : 'trumpetFace';
  const beat = time % PAW_TIME;
  if (beat < 0.6) return 'puffFace';
  return beat < 1.1 ? 'clenchFace' : 'deadpanFace';
}

function gallop(s: GameState): Mood {
  if (s.firstRun) return impatient(s.time);
  if (!s.taps && s.x > 810) return 'wailFace';
  if (!s.taps && s.x < 245) return 'deadpanFace';
  // Bunch up on the first push, then blow the pressure out every two strides.
  const stride = (s.x - 90) % 440;
  if (stride < 155) return 'clenchFace';
  if (stride < 305) return s.speed > 220 ? 'furyFace' : 'grinFace';
  return 'puffFace';
}

function airborne(s: GameState): Mood {
  const turn = s.airAct;
  if (turn?.turn === 'wind' && s.phaseTime - turn.turnAt < 0.48)
    return 'dizzyFace';
  if (s.flipActive) return s.flipProgress < 0.53 ? 'manicFace' : 'dizzyFace';
  if (s.vy > 132) return 'wailFace';
  if (s.phaseTime < 0.56) return 'manicFace';
  if (Math.abs(s.vy) < 44) return 'deadpanFace';
  return s.vy > 0 ? 'grinFace' : 'manicFace';
}

// Hold the mouth through an overlapping roll. At ordinary flight speed
// this gives a honk almost a third of a second, even on a slow phone.
function airFace(s: GameState): Mood {
  const take = passengerTake(s);
  if (take) return take.face;
  const at = s.airAct?.wingAt ?? s.crew?.honkAt ?? -10;
  const age = s.phaseTime - at;
  const wing = s.airAct?.wing ?? 'honk';
  if (age < 0.48) return mouth[wing];
  if (age < 0.86 && wing === 'honk' && !s.flipActive) return 'wailFace';
  return airborne(s);
}

function archiveFace(s: GameState): Mood | undefined {
  if (s.phase === 'compression') return 'grinFace';
  if (s.phase !== 'flight') return;
  const pass = s.crew?.last;
  if (pass && s.phaseTime - pass.at < 0.58 && pass.points)
    return pass.perfect ? 'shadesFace' : 'grinFace';
  if (s.flapPose > 0.05 || s.vy > 132) return 'wailFace';
  if (s.flipActive && s.flipProgress < 0.64) return 'grinFace';
  return;
}

function takeoffMood(s: GameState): Mood {
  if (s.phase === 'compression') return 'clenchFace';
  return s.vy < 0 ? 'manicFace' : 'wailFace';
}

function vaultFace(s: GameState): Mood | undefined {
  const v = s.vault;
  if (!v) return;
  const boot = v.buckAt > v.biteAt;
  if (vaultPulse(s, boot) < 0.24) return;
  return boot ? 'shadesFace' : 'furyFace';
}

/** Start the wind-up on the count, then let the apex kill the bravado. */
export function flightFace(s: GameState): Mood | undefined {
  const version = s.contentVersion ?? 0;
  if (version < 9) return;
  if (version === 9) return archiveFace(s);
  switch (s.phase) {
    case 'countdown':
      if (s.phaseTime < 0.72) return 'deadpanFace';
      return s.phaseTime < 1.44 ? 'grinFace' : 'manicFace';
    case 'runup':
      return gallop(s);
    case 'approach':
    case 'compression':
      return vaultFace(s) ?? takeoffMood(s);
    case 'flight':
      return airFace(s);
  }
  return;
}
