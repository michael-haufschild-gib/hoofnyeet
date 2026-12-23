import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';
import type { Action, Vault } from './receipts';

const idle: Vault = {
  bucks: 0,
  bites: 0,
  buckAt: -10,
  biteAt: -10,
  heelAt: -10,
  snapAt: -10,
};

/** The span exists only after committing to a jump that reaches the bed. A deliberate
 * false start, a hit post and old courses retain their original controls. */
export function vaultActive(s: GameState) {
  return (
    s.launchSpan !== undefined &&
    (s.phase === 'approach' || s.phase === 'compression')
  );
}

function strike(s: GameState, boot: boolean) {
  s.events.push({
    kind: 'crew',
    foley: true,
    sound: boot ? 'mule-bell' : 'teethchomp',
    x: s.x + (boot ? -64 : 72),
    y: s.y - 55,
    value: boot ? 0.9 : 0.63,
  });
}

function bite(v: Vault, at: number, hit: boolean): Vault {
  const next = { ...v, bites: v.bites + 1, biteAt: at };
  if (!hit) return next;
  if (v.bites) next.priorSnapAt = v.snapAt;
  next.snapAt = at;
  return next;
}

/** Keep both poses alive across mattress contact and launch. Consume no
 * flight charges. Store each update on its own immutable timeline sample. */
export function actVault(s: GameState, action: Action) {
  const t = s.time;
  const v = s.vault ?? idle;
  const boot = action === 'primary';
  if ((boot ? v.buckAt : v.biteAt) === t) return;
  const hit = t - (boot ? v.heelAt : v.snapAt) >= 0.31;
  s.vault = boot
    ? { ...v, bucks: v.bucks + 1, buckAt: t, heelAt: hit ? t : v.heelAt }
    : bite(v, t, hit);
  if (hit) strike(s, boot);
}

// A single hit does most of the work. Hammering one button never costs
// the other move, nor creates enough extra lift to skip the crew.
function shove(n: number) {
  return n ? Math.min(1, 0.55 + n * 0.15) : 0;
}

/** Pay the shove after spring contact to keep every jump on target. */
export function vaultLaunch(s: GameState) {
  if (!s.vault) return;
  s.vx += 52 * shove(s.vault.bucks);
  s.vy -= 12 * shove(s.vault.bites);
}

/** Bank the same kinetic energy on the ground. */
export function vaultCarry(v?: Vault) {
  return v ? 0.16 * shove(v.bucks) + 0.12 * shove(v.bites) : 0;
}

/** Spine jaw and brass dentures close together on the first accepted snap. */
export function biteOpening(age: number) {
  return 1 - smoothStep(0.105, 0.185, age);
}

/** Drives the boot and jaw bones from the scene clock, including replays.
 * A rapid second tap adds a fresh kick to the middle of the same stroke. */
export function vaultPulse(s: GameState, boot: boolean) {
  const v = s.vault;
  if (!v) return 0;
  const t = s.sceneTime ?? s.time;
  const dt = t - (boot ? v.buckAt : v.biteAt);
  if (dt < 0 || dt >= 0.42) return 0;
  const age = t - (boot ? v.heelAt : v.snapAt);
  const snap = Math.min(1, 0.25 + age * 13);
  return (
    (0.9 + 0.18 * Math.cos(dt * 49)) * snap * Math.min(1, (0.42 - dt) / 0.24)
  );
}
