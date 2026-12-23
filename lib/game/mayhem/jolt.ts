import { noise, type CarnageCue } from '../catalogue/escalation';
import type { GameState } from '../game-state';

/** Camera recoil. Offsets are fractions of the short side of the screen. */
export interface Jolt {
  x: number;
  y: number;
  roll: number;
  /** Punch towards the impact, on top of any crop that hides the edges. */
  push: number;
}

/** One hit worth feeling. `age` is in scene seconds. */
interface Blow {
  age: number;
  power: number;
  seed: number;
}

const LIFE = 0.95;

/** How hard one recorded cue hits the lens, from nothing to one. */
export function force(cue: CarnageCue) {
  if (cue.kind === 'nuclear' || cue.kind === 'boss') return 1;
  if (cue.kind === 'landing') return 0.3;
  if (cue.kind !== 'impact') return 0;
  const hit = cue.contact;
  if (!hit) return 0.3;
  if (hit.boot) return 1;
  if (hit.grade === 3) return Math.max(0.5, Math.min(1, hit.speed / 28));
  return hit.grade === 2 ? 0.24 : 0.05;
}

function smashes(s: GameState): Blow[] {
  const now = s.sceneTime ?? s.time;
  return (s.toll?.stops ?? []).flatMap(({ hit, slot }) => {
    const age = hit ? now - hit.at : -1;
    if (!hit || age < 0 || age > LIFE) return [];
    return [{ age, power: 0.7, seed: s.seed + slot }];
  });
}

function knocks({ wreck }: GameState): Blow[] {
  return (wreck?.carnage?.cues ?? []).flatMap((cue) => {
    const age = (wreck?.time ?? 0) - cue.at;
    const power = force(cue);
    if (!power || age < 0 || age > LIFE) return [];
    return [{ age, power, seed: cue.seed }];
  });
}

/** Everything still ringing in the lens at this frame. */
function blows(s: GameState): Blow[] {
  if ((s.contentVersion ?? 0) < 11 || !s.reactive) return [];
  const { phase, phaseTime: age, seed } = s;
  const takeoff =
    phase === 'flight' && age <= LIFE ? [{ age, power: 0.8, seed }] : [];
  return [...takeoff, ...smashes(s), ...knocks(s)];
}

function add(jolt: Jolt, { power, age, seed }: Blow) {
  const fade = power * Math.exp(-age * 6.2) * (1 - age / LIFE);
  const way = noise(seed, 41) * Math.PI * 2;
  const swing = Math.cos(age * 58);
  jolt.x += fade * swing * Math.cos(way);
  jolt.y += fade * Math.cos(age * 71) * (0.55 + 0.45 * Math.sin(way));
  jolt.roll += fade * Math.cos(age * 43) * (way > Math.PI ? 1 : -1);
  jolt.push += power * Math.exp(-age * 9);
}

function soft(value: number, limit: number) {
  return limit * Math.tanh(value);
}

/** Read the shake off the recorded hits. Seeking lands on the same frame, and
 * the picture holds still at full tilt while a hit-stop freezes the clock. */
export function jolt(s: GameState): Jolt | undefined {
  const sum = { x: 0, y: 0, roll: 0, push: 0 };
  for (const blow of blows(s)) add(sum, blow);
  if (Math.abs(sum.x) + Math.abs(sum.y) + sum.push < 0.004) return;
  return {
    x: soft(sum.x, 0.024),
    y: soft(sum.y, 0.03),
    roll: soft(sum.roll, 0.03),
    push: soft(sum.push, 0.07),
  };
}
