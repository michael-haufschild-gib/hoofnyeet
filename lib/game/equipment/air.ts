import { PHYSICS, type GameState } from '../game-state';
import { trigger } from './cues';

/** Accurate launches squeeze the hive against the trampoline. */
export function sting(s: GameState) {
  if (!s.equipment.includes('bees')) return;
  const force = s.quality >= 0.8 ? 2 : 1;
  s.vx += 70 * force;
  trigger(s, 'bees', s.time, force);
}

/** Decide which way the nose points before the flap reverses the descent. */
export function sneeze(s: GameState) {
  const hot = s.equipment.includes('pepper');
  if (s.equipment.includes('sneeze')) {
    const force = (s.vy > 0 ? 2 : 1) * (hot ? 2 : 1);
    s.vx += 44 * force;
    trigger(s, 'sneeze', s.time, force);
  }
  if (s.flaps === 0 && hot) {
    s.vx += 146;
    trigger(s, 'pepper', s.time);
  }
  if (s.equipment.includes('udder')) {
    s.vy -= PHYSICS.udderLift;
    trigger(s, 'udder', s.time);
  }
}

/** The kidney floats up once. The sealed milk line supplies extra pressure. */
export function leak(s: GameState) {
  if (
    s.vy < 0 ||
    !s.equipment.includes('balloon') ||
    s.gearCues?.some((c) => c.item === 'balloon')
  )
    return;
  const milk = s.equipment.includes('udder');
  s.vy -= milk ? 102 : 66;
  trigger(s, 'balloon', s.time, milk ? 2 : 1);
}

/** Complete the somersault before collecting the bonus and shaking out birds. */
export function whisk(s: GameState) {
  if (s.flips <= 4 && s.equipment.includes('beater')) {
    s.vx += 52;
    trigger(s, 'beater', s.time, s.flips);
  }
  if (s.flips === 2 && s.equipment.includes('wig')) {
    s.vy -= 58;
    trigger(s, 'wig', s.time);
  }
}

/** Duplicate passengers also repay an accurate catch. */
export function smitten(s: GameState) {
  if (!s.equipment.includes('cupid')) return;
  s.vx += 72;
  trigger(s, 'cupid', s.time);
}
