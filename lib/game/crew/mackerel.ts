import {
  GATE,
  arrivingFriend,
  untilGate,
  type CrewId,
  type FlightCrew,
  type SkyFish,
} from '../catalogue/crew';
import { PHYSICS, type GameState } from '../game-state';

// The school overtakes from beneath the parade.
// Heights here are measured at the sole, like the delivery rings.
const DEPTH = 102;
const SKIP = 0.85;
const REACH = 40;
const SPEED = 360;
const OPEN = 0.7;

/** The duck and hen haul their fish ahead, the pig and cow have trouble
 * keeping up. The seal and goose arrive with theirs. */
function delay(friend: CrewId) {
  if (friend === 'quack' || friend === 'eggatha') return -0.35;
  if (friend === 'porkchop' || friend === 'moonique') return 0.675;
  return 0.225;
}

// Forecast the fall through a quarter second of reaction time. Let a late
// entry ride the same school only if there's still time to see a cue.
function canMeet(s: GameState, until: number) {
  const start = Math.max(s.flapCooldown, until - OPEN);
  const descent = s.vy + PHYSICS.gravity * s.mod.gravity * (start + 0.25);
  return until - start >= 0.56 && descent <= 54;
}

// On heavy courses, the last swimmer can arrive after the rider has
// already dropped out of the current. Intercept alongside the recruit
// instead. Never change an appointment after drawing the fish.
function shoalAt(s: GameState, crew: FlightCrew) {
  const gate = untilGate(crew.gate, 0);
  const late = gate + delay(arrivingFriend(crew));
  if ((s.contentVersion ?? 0) < 9 || s.mod.gravity <= 1) return late;
  if (crew.fish && crew.fish.at >= gate - 0.35) return crew.fish.at;
  return canMeet(s, late - s.phaseTime) ? late : Math.min(late, gate + 0.225);
}

function overtake(s: GameState, crew: FlightCrew) {
  if (!(crew.gate % 2) || s.y > PHYSICS.jetstreamAltitude + 6 || !s.flaps)
    return;
  const gap = untilGate(crew.gate, s.phaseTime);
  if (gap > GATE.warning || gap <= 0) return;
  const at = shoalAt(s, crew);
  if (crew.fish?.at === at || !canMeet(s, at - s.phaseTime)) return;
  s.crew = { ...crew, fish: { since: s.phaseTime, at } };
}

/** A wing can push down into the current only near its surface. The
 * remaining lift continues to decay. No horn or spare input adds energy. */
function charged(s: GameState) {
  return s.flaps > 0 && s.y <= PHYSICS.jetstreamAltitude + 17 && s.vy <= 59;
}

/** The coloured wing and the approaching herring share one generous
 * window. Ordinary flaps remain available during the count-in. */
export function diveCue(s: GameState) {
  const fish = s.crew?.fish;
  if (!fish || !s.flaps) return;
  if (fish.dive !== undefined)
    return s.phaseTime - fish.dive < SKIP ? 'riding' : undefined;
  const gap = fish.at - s.phaseTime;
  if (gap < 0.31 || !charged(s)) return;
  return gap <= OPEN && s.flapCooldown <= 0 ? 'now' : 'soon';
}

/** The primary pad still spends exactly one wing. A glancing or late
 * press can start the dive without guaranteeing a fish. */
export function dip(s: GameState) {
  const crew = s.crew;
  const fish = crew?.fish;
  if (!crew || !fish || fish.dive !== undefined || !charged(s)) return;
  const gap = fish.at - s.phaseTime;
  if (gap > OPEN || gap <= 0) return;
  s.crew = { ...crew, fish: { ...fish, dive: s.phaseTime } };
}

/** A downward stroke bends the surface of the jetstream for one
 * parabolic skip. Integrate free flight relative to that moving surface. */
export function slipstream(s: GameState, time: number) {
  const start = s.crew?.fish?.dive;
  if (start === undefined) return PHYSICS.jetstreamAltitude;
  const u = (time - start) / SKIP;
  if (u <= 0 || u >= 1) return PHYSICS.jetstreamAltitude;
  return PHYSICS.jetstreamAltitude + 4 * DEPTH * u * (1 - u);
}

/** Actual separation between hoof and fish. Both movement and contact use
 * this path, including when a slower horse changes speed before the hit. */
export function shoal(s: GameState, fish: SkyFish) {
  return {
    x: (fish.at - s.phaseTime) * SPEED,
    y: s.y - PHYSICS.jetstreamAltitude - DEPTH,
  };
}

function impulse(s: GameState, fish: SkyFish) {
  if (fish.dive === undefined || fish.ride || s.phaseTime > fish.at) return 0;
  const { x, y } = shoal(s, fish);
  const distance = Math.hypot(x, y);
  if (distance > REACH || distance === 0) return 0;
  const u = (s.phaseTime - fish.dive) / SKIP;
  const swing = (4 * DEPTH * (1 - 2 * u)) / SKIP;
  const falling = s.y > slipstream(s, s.phaseTime) ? s.vy : 0;
  // Normal component of closing speed. At an effective mass ratio of
  // 1:4 and restitution .55, the rider takes 31% along the normal.
  const speed = (SPEED * x - (falling + swing) * y) / distance;
  return Math.max(0, Math.round((0.31 * speed * x) / distance));
}

/** The first recruit releases a school. Each even guest can bring
 * one fish, with an immutable contact receipt for replays. */
export function swim(s: GameState) {
  const crew = s.crew;
  if (s.bill?.apex !== 'shoal' || !crew || !s.reactive || !crew.team.length)
    return;
  const fish = crew.fish;
  if (fish) {
    const push = impulse(s, fish);
    if (push > 0) {
      const ride = { at: s.phaseTime, push };
      s.vx += push;
      s.crew = { ...crew, fish: { ...fish, ride } };
      s.events.push({
        kind: 'crew',
        sound: 'water',
        x: s.x,
        y: s.y,
        value: 0.8,
      });
      return;
    }
  }
  overtake(s, crew);
}
