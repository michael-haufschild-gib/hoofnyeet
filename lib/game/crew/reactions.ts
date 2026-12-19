import type { FlightCrew, Recruitment } from '../catalogue/crew';
import type { GameState } from '../game-state';

// A double take runs on the actual crossing, even during a freeze or a
// replay seek. Leave enough of the second face to read at 15 Hz.
const takes = {
  flyby: [0.8, 'aghastFace', 0.61, 'deadpanFace'],
  catch: [0.82, 'grinFace', 0.35, 'winkFace'],
  star: [0.88, 'shadesFace', 0.54, 'winkFace'],
  kiss: [0.84, 'smittenFace', 0.44, 'purseFace'],
  stampede: [1.2, 'trumpetFace', 0.32, 'roarFace'],
} as const;

function response(s: GameState, crew: FlightCrew, guest: Recruitment) {
  if (!guest.points) {
    // One double take for the first near miss or a broken streak.
    if (crew.gate === 1 || guest.lostStreak) return 'flyby';
    return;
  }
  if (guest.stampede) return 'stampede';
  if (s.equipment.includes('cupid')) return 'kiss';
  return guest.perfect ? 'star' : 'catch';
}

/** The mouth and body answer the same visitor. A fresh input always wins. */
export function passengerTake(s: GameState) {
  const crew = s.crew;
  const guest = crew?.last;
  if (!crew || !guest || !s.reactive) return;
  const age = s.phaseTime - guest.at;
  if (age < 0 || age >= takes.stampede[0]) return;
  const wing = s.airAct?.wingAt ?? crew.honkAt;
  // A press on the displayed crossing has the stamp of that same tick.
  if (guest.at <= Math.max(wing, s.airAct?.turnAt ?? -10)) return;
  const action = response(s, crew, guest);
  if (!action) return;
  const [span, first, turn, last] = takes[action];
  if (age >= span) return;
  const progress = age / span;
  return { action, progress, face: progress < turn ? first : last };
}
