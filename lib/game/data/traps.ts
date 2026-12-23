import type { Mechanism } from '../catalogue/catastrophes';

/** One escapement step per beat. The cuckoo and the opera boss share
 * the same smooth start and stop at both ends of the stroke. */
export function tickAngle(t: number) {
  const whole = Math.floor(t);
  const u = Math.min(1, (t - whole) * 1.45);
  return ((whole + u * u * (3 - 2 * u)) * Math.PI) / 2;
}

/** Motion about the entrance mark. The rig applies clearance for the rotating silhouette. */
export function localPath(kind: Mechanism, t: number) {
  switch (kind) {
    case 'flush': {
      const angle = t * 1.84;
      return {
        drift: -114 * Math.sin(angle),
        lift: 93 * (1 - Math.cos(angle)),
        angle,
      };
    }
    case 'serve':
      return {
        drift: -95 * t,
        lift: 92 * Math.abs(Math.sin(2.85 * t)),
        angle: -1.25 * t,
      };
    case 'buck': {
      const phase = t * 1.9;
      const kick = Math.sin(phase);
      return {
        drift: -120 * (1 - Math.cos(phase)),
        lift: 77 * Math.max(0, kick) ** 3,
        angle: -0.44 * kick,
      };
    }
    case 'peal': {
      const beat = (t * Math.PI) / 1.75;
      const swing = Math.sin(beat);
      return {
        drift: -76 * swing,
        lift: 80 * (1 - Math.cos(2 * beat)),
        angle: 0.54 * swing,
      };
    }
    case 'squeeze': {
      const wave = Math.sin(2.38 * t);
      return {
        drift: -58 * t - 81 * wave,
        lift: 40 * wave * wave,
        angle: 0.29 * wave,
      };
    }
    case 'escapement': {
      const angle = tickAngle(t);
      const sweep = Math.sin(angle);
      return { drift: -74 * sweep, lift: 42 * sweep * sweep, angle };
    }
  }
  return lastCircuit(kind, t);
}

// The trap and its shadow share the same free-running time. Make the
// direction change the joke. Glue snaps back, a DJ scratches backwards.
function lastCircuit(kind: Mechanism, t: number) {
  switch (kind) {
    case 'peel': {
      const pull = Math.sin(1.93 * t);
      return { drift: -162 * pull, lift: 98 * pull ** 2, angle: 0.78 * pull };
    }
    case 'toss': {
      const swing = Math.sin(2.18 * t);
      return {
        drift: -60 * t + 49 * swing,
        lift: 126 * Math.abs(swing),
        angle: -2.07 * t,
      };
    }
    case 'pulse': {
      const pump = Math.sin(2.65 * t);
      return {
        drift: -104 + 70 * Math.cos(1.325 * t),
        lift: 94 * pump ** 4,
        angle: 0.2 * Math.cos(2.65 * t),
      };
    }
    case 'scratch': {
      const cue = Math.sin(4.4 * t);
      return {
        drift: -82 * t + 51 * cue,
        lift: 33 * (1 - Math.cos(3.1 * t)),
        angle: -2.74 * t + 1.1 * cue,
      };
    }
    case 'hatch': {
      const skip = Math.sin(2.06 * t);
      return { drift: -74 * t, lift: 157 * skip * skip, angle: skip * 0.59 };
    }
    case 'orbit': {
      const spin = 1.98 * t;
      return {
        drift: 123 * Math.cos(spin) - 101,
        lift: 92 * (1 + Math.sin(spin)),
        angle: spin * 1.27,
      };
    }
  }
  return finalLap(kind, t);
}

// Every machine enters on its own axis. A long drag over ice, the
// weightless pause after the drop, and a gunslinger's double recoil.
function finalLap(kind: Mechanism, t: number) {
  switch (kind) {
    case 'slalom': {
      const edge = Math.sin(2.65 * t);
      return {
        drift: -80 * t - 89 * edge,
        lift: 32 * edge ** 4,
        angle: -0.58 * edge,
      };
    }
    case 'waterslide': {
      const wave = Math.cos(1.86 * t);
      return {
        drift: -133 * Math.sin(1.86 * t),
        lift: 44 * (1 + wave) ** 2,
        angle: 0.5 * wave - 0.34,
      };
    }
    case 'swoop': {
      const wing = Math.sin(2.04 * t);
      return {
        drift: 116 * wing - 35 * t,
        lift: 149 * wing * wing,
        angle: -0.68 * Math.sin(4.08 * t),
      };
    }
    case 'exhume': {
      const lid = Math.sin(2.15 * t);
      return {
        drift: -47 * (1 - Math.cos(2.15 * t)),
        lift: 112 * lid ** 4,
        angle: 0.52 * lid,
      };
    }
    case 'draw': {
      const shot = Math.sin(3.2 * t);
      return {
        drift: -91 * t - 61 * shot ** 3,
        lift: 34 * (1 - Math.cos(6.4 * t)),
        angle: 0.63 * shot,
      };
    }
    case 'whisk': {
      const turn = 1.73 * t;
      return {
        drift: -139 * Math.sin(turn),
        lift: 76 * (1 + Math.sin(2 * turn)),
        angle: -1.6 * turn,
      };
    }
  }
  return undefined;
}
