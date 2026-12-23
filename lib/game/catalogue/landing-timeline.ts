import { WORLDS, type WorldId } from '../content';
import { GOLD_QUALITY } from '../data/takeoff';
import type { AirAct } from '../acts/receipts';
import type { Routine } from '../routine';

type LandingRoutine = Pick<Routine, 'elements' | 'counts'>;

interface LandingFacts {
  world: WorldId;
  seed: number;
  contentVersion?: number;
  reactive: boolean;
  launchSpan?: number;
  airAct?: Pick<AirAct, 'wings'>;
  routine?: LandingRoutine;
  distance: number;
  impactSpeed: number;
  impactRotation: number;
  flipActive: boolean;
  flips: number;
  quality: number;
}

/**
 * Selects which landing set plays: its copy in `LANDINGS`, its beat timeline
 * and the carnage the renderer stages. `land` picks one; nothing else may.
 */
export type LandingId =
  | 'haystack'
  | 'mud'
  | 'accordion'
  | 'cartwheel'
  | 'fence'
  | 'sheep'
  | 'ballet'
  | 'dignified';
/**
 * Presentation copy per landing: the headline, the award banner `land`
 * announces, the results-screen description and three judge cards. Text only —
 * none of it feeds the physics or the score.
 */
export const LANDINGS: Record<
  LandingId,
  { name: string; award: string; description: string; judges: string[] }
> = {
  haystack: {
    name: 'Farm to stable.',
    award: 'THE FLAT-PACK THOROUGHBRED',
    description:
      'A walking horse parcel. Returned to the baler for extra packaging.',
    judges: ['9.2', 'CUBE', '?!'],
  },
  mud: {
    name: 'Moistly dead.',
    award: 'THE SPECIAL DELIVERY',
    description:
      'Premium rescue, express re-injury, and an invoice you cannot outrun.',
    judges: ['8.7', 'BURP', '10'],
  },
  accordion: {
    name: 'Unidentified falling object.',
    award: 'REJECTED BY RECYCLING',
    description:
      'An alien collects your skeleton, checks its quality, and returns it.',
    judges: ['8.4', 'OOF', 'RIP'],
  },
  cartwheel: {
    name: 'Bone voyage.',
    award: 'SOME ASSEMBLY REQUIRED',
    description: 'One piano for the performance. Another for the encore.',
    judges: ['10', '???', 'WHEE'],
  },
  fence: {
    name: 'Out of bodywork.',
    award: 'THE DELICATE WASH',
    description:
      'Hung out to dry. The care label specifically forbade tumble-drying.',
    judges: ['7.8', 'ART', '9.1'],
  },
  sheep: {
    name: 'The replacement has arrived.',
    award: 'EMPLOYEE OF THE MUTTON',
    description: 'A sheep gets your helmet, your job, and a standing ovation.',
    judges: ['BAA', 'YUM', 'BAA'],
  },
  ballet: {
    name: 'Pointe of impact.',
    award: 'THE PUNCHLINE PIROUETTE',
    description:
      'A crown for the prima ballerina. A boxing glove for the encore.',
    judges: ['10', 'BRAVO', 'RIP'],
  },
  dignified: {
    name: 'Famous last hooves.',
    award: 'THE TWO SECONDS OF DIGNITY',
    description:
      'The ghost was leaving peacefully. Its helmet filed an objection.',
    judges: ['10', '10', 'BONK'],
  },
};

const CONTACT: Record<LandingId, number> = {
  haystack: 0.8,
  mud: 0.9,
  accordion: 0.85,
  cartwheel: 0.4,
  fence: 0.65,
  sheep: 0.7,
  ballet: 1.25,
  dignified: 2.05,
};
/**
 * Playback speed of the landing replay as a fraction of real time, so the clip
 * runs at half speed and occupies twice its recorded length.
 */
export const REPLAY_RATE = 0.5;
/**
 * The cue times for a landing, in seconds on the landing phase clock and all
 * derived from the moment of contact: the follow-up beats, the slice of the
 * recording to show again, and `freeze`, the hold on the impact frame.
 */
export function landingTimeline(id: LandingId) {
  const impact = CONTACT[id];
  return {
    impact,
    secondary: impact + 1.45,
    ghost: impact + 1.85,
    secondImpact: impact + 2.8,
    end: impact + 4.1,
    freeze: 0.085,
    replayStart: Math.max(0, impact - 0.4),
    replayEnd: impact + 1.2,
  };
}
/**
 * Wall-clock seconds the slow-motion replay of a landing occupies, which is how
 * long the replay phase runs before the results take over.
 */
export function replayDuration(id: LandingId) {
  const t = landingTimeline(id);
  return (t.replayEnd - t.replayStart) / REPLAY_RATE;
}

/** Reactive endings share the crash clock but have distinct visual consequences. */
export const AFTERMATHS: Record<
  LandingId,
  { warning: string; arrival: string; verdict: string; sound: string }
> = {
  haystack: {
    warning: 'THE PARCEL HAS LEARNED TO WALK.',
    arrival: 'FREE-RANGE. BOXED. SLIGHTLY CONFUSED.',
    verdict: 'BACK IN THE BOX. NOW WITH EXTRA LEGS.',
    sound: 'baler',
  },
  mud: {
    warning: 'PREMIUM RESCUE IS ON ITS WAY.',
    arrival: 'SAME-DAY DELIVERY. DIFFERENT-DAY SPINE.',
    verdict: 'DELIVERY FEE: ONE SPINE. TIP NOT INCLUDED.',
    sound: 'honk',
  },
  accordion: {
    warning: 'YOUR SKELETON HAS ATTRACTED AN INVESTOR.',
    arrival: 'PLEASE SEPARATE YOUR BONES FOR RECYCLING.',
    verdict: 'RECYCLING HAS REJECTED YOU.',
    sound: 'ufo',
  },
  cartwheel: {
    warning: 'THE AUDIENCE HAS REQUESTED AN ENCORE.',
    arrival: 'YOU ARE NOW IN B FLAT.',
    verdict: 'THE ENCORE WAS ALSO A PIANO.',
    sound: 'piano',
  },
  fence: {
    warning: 'DIGNITY: DELICATE WASH.',
    arrival: 'PLEASE DO NOT TUMBLE-DRY THE HORSE.',
    verdict: 'THE CARE LABEL WAS A SUGGESTION.',
    sound: 'woodbreak',
  },
  sheep: {
    warning: 'MANAGEMENT HAS FOUND YOUR REPLACEMENT.',
    arrival: 'THE SHEEP WOULD LIKE YOUR LOCKER KEY.',
    verdict: 'TEMPORARY HORSE. PERMANENT SHEEP.',
    sound: 'sheep',
  },
  ballet: {
    warning: 'A PERFECT TEN FROM THE GOOSE JURY!',
    arrival: 'PRIMA BALLERINA. MINOR STRUCTURAL DAMAGE.',
    verdict: 'THE JUDGES HAVE REMOVED YOUR POINTES.',
    sound: 'metalcrash',
  },
  dignified: {
    warning: 'FINALLY. AN ATHLETE WITH SOME DIGNITY.',
    arrival: 'FINALLY, SOME PEACE AND—',
    verdict: 'RETURN TO SENDER. POSTAGE DUE.',
    sound: 'metalcrash',
  },
};

/** Threshold in world units per second between a splash and an accordion. */
export const HARD_IMPACT = 1130;

/**
 * Original landing selector for scripted flights and older versions. Order is the
 * contract: an interrupted rotation, then a triple-flip flourish, then a clean
 * high-quality launch, then a hard impact, each pre-empting the distance-keyed
 * fallback. `distance` is metres, `impactSpeed` world units per second and
 * `quality` a 0..1 launch accuracy.
 */
export function chooseLanding(
  distance: number,
  impactSpeed: number,
  interruptedFlip: boolean,
  flips: number,
  quality: number,
): LandingId {
  if (interruptedFlip) return 'cartwheel';
  if (flips >= 3 && Math.floor(distance) % 3 === 0) return 'ballet';
  if (quality > 0.88 && flips === 0) return 'dignified';
  if (impactSpeed > HARD_IMPACT) return 'accordion';
  return drawLanding(Math.floor(Math.max(0, distance) / 37));
}

const arrivals: readonly LandingId[] = [
  'haystack',
  'mud',
  'accordion',
  'fence',
  'sheep',
  'ballet',
];

function modulo(value: number, period: number) {
  return ((value % period) + period) % period;
}

function drawLanding(index: number) {
  return arrivals[modulo(index, arrivals.length)] ?? 'haystack';
}

// Rotate even when the player nails the same launch on every course.
// Only archived, guided courses need a long jump to join the rotation.
function surprise(s: LandingFacts) {
  const version = s.contentVersion ?? 0;
  if (version < 10 || !s.reactive || !s.launchSpan) return;
  const flurry = s.airAct?.wings ?? 0;
  if (version === 10 && s.launchSpan < 270 && !flurry) return;
  const course = WORLDS.findIndex((w) => w.id === s.world);
  // A stage advances the seed by 719, one slot back. Keep both courses
  // of a Tour pair on the same six-show cycle. Counting pairs backwards
  // keeps the next act from repeating the boss's landing.
  const pair = Math.floor(course / 2);
  const show = drawLanding(s.seed + flurry - pair);
  return version >= 11 && show === 'accordion' && s.quality >= GOLD_QUALITY
    ? 'dignified'
    : show;
}

const hoofFalls = ['cartwheel', 'haystack', 'sheep'] as const;
const cleanups = ['mud', 'fence', 'haystack'] as const;

// Most stunts keep the hooves down even when a player never stops turning.
// After a triple, give the run of tricks its own rotating encore. Three
// gastric axels still call for a rescue, a wash or a very tight parcel.
function feetFirst(s: LandingFacts, beans: number) {
  const acts = beans >= 3 ? cleanups : hoofFalls;
  if ((s.contentVersion ?? 0) < 10 || s.flips <= 3) return acts[0];
  return acts[modulo(s.seed, acts.length)] ?? acts[0];
}

// The muzzle starts raised. Hooves lead until 60° and return at 330°.
// Nose, back and tail each get a quarter turn. Round to whole degrees so
// a 240° hit cannot slip back into the laundry from accumulated tick error.
function bailLanding(s: LandingFacts, beans = 0): LandingId {
  const angle = Math.round((s.impactRotation * 180) / Math.PI);
  // Eject can pitch backwards and Disco turns twice. Keep the full angle
  // on the ragdoll, counting only the final turn for the landing show.
  const degrees = (s.contentVersion ?? 0) >= 10 ? modulo(angle, 360) : angle;
  if (degrees < 60 || degrees >= 330) return feetFirst(s, beans);
  if (degrees < 150) return 'haystack';
  return degrees < 240 ? 'fence' : 'sheep';
}

/** A bail follows the angle of contact. A clean show follows the last trick. */
function routineLanding(s: LandingFacts, routine: LandingRoutine): LandingId {
  if (s.flipActive) return bailLanding(s, routine.counts.bean);
  const last = routine.elements[routine.elements.length - 1];
  switch (last?.trick) {
    case 'spiral':
    case 'axel':
      return 'ballet';
    case 'layback':
      return last.low ? 'dignified' : 'accordion';
    case 'star':
      return 'fence';
    case 'bean':
      return 'mud';
  }
  // Centred catches add speed in v8. They mustn't spoil a clean triple.
  const hard = s.impactSpeed > HARD_IMPACT;
  if (hard && (s.contentVersion ?? 0) < 8) return 'accordion';
  if (last && last.chain >= 3) return 'ballet';
  return hard ? 'accordion' : 'mud';
}

/** Since v7 a completed or bailed trick can steer the ending. Keep the
 * original spread for players who never roll. */
export function selectLanding(s: LandingFacts) {
  if (s.reactive && (s.contentVersion ?? 0) >= 7 && s.routine?.elements.length)
    return routineLanding(s, s.routine);
  return (
    surprise(s) ??
    chooseLanding(s.distance, s.impactSpeed, s.flipActive, s.flips, s.quality)
  );
}
