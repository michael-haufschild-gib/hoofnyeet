import type { WorldId } from '../../content';
import { partyAt, type Look } from './cast';

/** From the nicest morning to the moment before it falls down. */
export type Mood = 'happy' | 'nervous' | 'scream' | 'melting' | 'burnt';

/** A drawing with the middle of its face, as a share of its size, and the
 * enlargement that keeps the face as big as the first one. */
interface Face {
  art: string;
  grow: number;
  x: number;
  y: number;
}

/** Whatever shines on a course. */
interface Heaven {
  looks: Record<Mood, Face>;
  /** Lamps hang from a ceiling. */
  hangs: boolean;
  /** Losing its composure takes a lot of blood with it. */
  bursts: boolean;
  /** What is left on the ground: how wide it is, and how flat. */
  plate: { art: string; wide: number; flat: number };
}

const SUN: Heaven = {
  looks: {
    happy: { art: 'mayhem-sun', grow: 1, x: 0.015, y: 0.035 },
    nervous: { art: 'mayhem-sun-nervous', grow: 0.95, x: 0.018, y: -0.01 },
    scream: { art: 'mayhem-sun-scream', grow: 1.14, x: 0.019, y: 0.06 },
    melting: { art: 'mayhem-sun-melting', grow: 1, x: 0.02, y: 0 },
    burnt: { art: 'mayhem-sun-burnt', grow: 1.08, x: 0.035, y: 0.05 },
  },
  hangs: false,
  bursts: false,
  plate: { art: 'mayhem-sun-egg', wide: 2.5, flat: 1 },
};

function face({ art, size }: Look): Face {
  return { art, grow: size, x: 0, y: 0 };
}

/** The sun of the meadow, or whoever stands in for it. */
export function heavenAt(world: WorldId): Heaven {
  const { sky } = partyAt(world);
  if (!sky) return SUN;
  const fear = face(sky.fear);
  const hell = face(sky.hell);
  return {
    looks: {
      happy: face(sky.nice),
      nervous: fear,
      scream: fear,
      melting: hell,
      burnt: hell,
    },
    hangs: sky.hangs,
    bursts: true,
    plate: { art: hell.art, wide: hell.grow * 1.1, flat: 0.66 },
  };
}
