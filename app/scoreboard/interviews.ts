import type { PonyId } from '@/lib/game/catalogue/cosmetics';
import { campaignStep } from '@/lib/game/campaign';
import type { RunState } from '@/lib/game/run';
import type { WorldId } from '@/lib/game/content';
import { RINGS } from '@/lib/game/catalogue/encores/rail';
import { replies, type Mood } from './interview-lines';
import { CREW, type CrewId } from '@/lib/game/catalogue/crew';
import type { GameState } from '@/lib/game/simulation';

/** Ask specifically about something the player did. A late stomp mustn't
 * steal every interview, so let the earlier acts take a turn too. */
export function eyewitnessQuote(game: GameState) {
  const scene = game.wreck;
  const won = game.crew?.witness?.verdict?.won;
  const teeth = scene?.show?.duet?.bite;
  if (teeth && won) return 'I’m halfway to a face.';
  if (teeth) return 'I’ve had two encores and a filling.';
  if (scene?.eye?.winds === 3) return 'He’s still watching. From a ditch.';
  if (won) return 'He said to take a good look.';
  return danceQuote(scene);
}

function danceQuote(scene: GameState['wreck']) {
  const partner = scene?.show?.polka;
  if (!partner) return;
  if (partner.chain >= 3) return 'All four of my feet are left.';
  return CREW[partner.friend].name + ' led. I was the floor.';
}

/** Select the single costume sheet for this interview after play stops. */
export function publicityStill(
  game: GameState,
  champion: boolean,
  pony: PonyId,
  run: RunState,
) {
  const role = pony === 'buttercup' ? 'curtain' : 'curtain-' + pony;
  const opening =
    (game.contentVersion ?? 0) >= 10 ? live(game, run, pony) : undefined;
  // Back-to-back personal bests already have a banner. Keep the face
  // that belongs to the gag when an active prop shares this picture.
  const record =
    champion &&
    !opening?.act &&
    !game.failed &&
    (run.status === 'pitstop' || run.status === 'won');
  const mood = record ? 'cup' : (opening?.mood ?? expression(game, champion));
  return {
    opening,
    mood,
    skin: pony + '-' + mood,
    src: '/arcade/' + role + '-' + mood + '.webp?rig=1',
    comments: replies.captions[pony][mood],
  };
}

function expression(game: GameState, champion: boolean): Mood {
  if (game.failed) return 'dizzy';
  if (champion) return 'cup';
  if (game.world === 'candy') return 'doughnut';
  return game.wreck?.show?.stomp || game.flips >= 4 ? 'cool' : 'dizzy';
}

type Act =
  | 'punch'
  | 'fart'
  | 'boot'
  | 'brain'
  | 'spit'
  | 'duck'
  | 'flags'
  | 'royal'
  | 'power'
  | 'guest';

interface Interview {
  answer: string;
  mood: Mood;
  act?: Act;
  friend?: CrewId;
}

const scalps: Record<WorldId, string> = {
  farm: 'I shat a whole combine.',
  candy: 'Jawbreaker’s on soup now.',
  carnival: 'Piano man needs a dentist.',
  office: 'HR’s shitting feathers.',
  moon: 'I milked the damn spaceship.',
  afterlife: 'Death needed mouth-to-mouth.',
  reef: 'I sat on the king. He flushed.',
  feast: 'Guess who got stuffed?',
  jurassic: 'I made bacon go extinct.',
  opera: 'The soprano sings bass now.',
  gut: 'I gave the Pope a rupture.',
  clock: 'The early bird got my arse.',
  glue: 'He’s stuck to my tits.',
  chapel: 'I’ve made a widow very happy.',
  vault: 'He sucks. Gordon sucks harder.',
  radio: 'I scratched his cock. Twice.',
  hatchery: 'My egg just called me a cunt.',
  uranus: 'I ripped him a second orbit.',
  morgue: 'I’ve just been discharged. Mostly from the nose.',
  flume: 'Nobody said the shallow end was live.',
  aviary: 'I tucked her beak in for her.',
  crypt: 'She can have the family jewels. I use a spare.',
  noon: 'I shot first. From both ends.',
  nebula: 'I gave him a good whisking.',
};

function defeat(game: GameState, run: RunState, pony: PonyId): Interview {
  if (run.status === 'lost')
    return { answer: replies.lost[pony], mood: 'dizzy' };
  if (game.failed) {
    if (game.jumpMiss === 'early')
      return { answer: 'I overtook my legs.', mood: 'dizzy' };
    if (run.attempt > 1 && game.jumpMiss === 'post')
      return { answer: 'That post has my bite mark.', mood: 'dizzy' };
    return { answer: 'Was that the practice one?', mood: 'dizzy' };
  }
  const rude = game.wreck?.show?.antics?.farts;
  if (rude)
    return {
      answer: 'My arse won. The rest lost.',
      mood: 'doughnut',
      act: 'fart',
    };
  return {
    answer: game.boss
      ? 'Rematch. Hold my teeth.'
      : 'Give me another crack at it.',
    mood: 'dizzy',
  };
}

function floor(game: GameState, pony: PonyId): Interview {
  const scene = game.wreck?.show;
  const gas = scene?.antics?.farts ?? 0;
  const fists = scene?.antics?.punches ?? 0;
  if (gas > fists)
    return { answer: replies.flatulence[pony], mood: 'doughnut', act: 'fart' };
  if (fists)
    return { answer: replies.boxing[pony], mood: 'dizzy', act: 'punch' };
  if (scene?.bounces)
    return { answer: 'The floor keeps hitting back.', mood: 'dizzy' };
  return { answer: 'I let gravity do the dirty bit.', mood: 'cool' };
}

function turns(n: number) {
  return (n === 1 ? 'One turn' : n + ' turns') + '. Which end’s my arse?';
}

function stunt(game: GameState): Interview {
  const crew = game.crew;
  const rally = crew?.rally;
  if (rally?.hits.some((hit) => hit.seat === rally.queen))
    return {
      answer: 'Enjoy my pants, Your Majesty.',
      mood: 'cool',
      act: 'royal',
    };
  if (crew?.fish?.ride)
    return { answer: 'I rode a fucking herring.', mood: 'cool' };
  if ((game.airAct?.brainAt ?? -1) >= 0)
    return {
      answer: 'My brain ran off without me.',
      mood: 'cool',
      act: 'brain',
    };
  if ((game.airAct?.spitAt ?? -1) >= 0)
    return { answer: 'The bogey had eyes.', mood: 'cool', act: 'spit' };
  if ((crew?.honkAt ?? -1) >= 0)
    return { answer: 'I speak fluent traffic.', mood: 'cool', act: 'duck' };
  if (game.flips)
    return {
      answer: turns(game.flips),
      mood: 'cool',
    };
  return { answer: 'I saw my stable from up there.', mood: 'cool' };
}

function passengers(game: GameState): Interview {
  const friend =
    game.wreck?.show?.lastCall?.friend ?? game.crew?.team[0]?.friend;
  if (friend)
    return {
      answer: CREW[friend].name + ' owes me a new arse.',
      mood: 'dizzy',
      act: 'guest',
      friend,
    };
  return { answer: 'Nobody wanted a lift.', mood: 'dizzy' };
}

function punchline(game: GameState, pony: PonyId, encore = false): Interview {
  const stomp = game.wreck?.show?.stomp;
  if (!stomp?.strike)
    return {
      answer: encore
        ? 'That was my good side.'
        : 'My teeth are still airborne.',
      mood: 'dizzy',
    };
  if (encore)
    return {
      answer: 'If you see the other boot, run.',
      mood: 'doughnut',
      act: 'boot',
    };
  if (stomp.charge.apex)
    return {
      answer: 'Nailed it. Who wears a size 600?',
      mood: 'cool',
      act: 'boot',
    };
  return { answer: replies.socks[pony], mood: 'dizzy', act: 'boot' };
}

// A boost on the sixth or last bounce or as the bank closes is automatic.
// Only the other, hand-fired boosts unleashed the equipped ability.
function spent(game: GameState) {
  const bank = game.wreck?.show?.bank;
  return bank?.boosts?.some(
    ({ at, bounces }) =>
      at !== bank.closedAt &&
      bounces !== RINGS.interval &&
      bounces !== RINGS.count,
  );
}

function aftershock(game: GameState): Interview {
  const act = game.wreck?.show?.antics;
  if (act?.farts && act.punches)
    return { answer: 'Punch drunk. Fart sober.', mood: 'cool', act: 'punch' };
  if (act?.farts)
    return {
      answer: 'I can still hear it breathing.',
      mood: 'dizzy',
      act: 'fart',
    };
  if (act?.punches)
    return { answer: 'My molar’s in that glove.', mood: 'cool', act: 'punch' };
  return { answer: 'I held it in the whole way.', mood: 'doughnut' };
}

function sideshow(game: GameState): Interview {
  const scene = game.wreck?.show;
  if (scene?.duet?.bite)
    return { answer: 'The choir bit me back.', mood: 'dizzy' };
  if (scene?.surgery?.links.length)
    return { answer: 'They stitched my arse shut.', mood: 'doughnut' };
  if (scene?.pinball?.shots.some((s) => s.potted !== undefined))
    return { answer: 'They potted my left bollock.', mood: 'dizzy' };
  const partner = scene?.polka?.friend;
  if (partner)
    return {
      answer: CREW[partner].name + ' danced on my liver.',
      mood: 'cool',
      act: 'guest',
      friend: partner,
    };
  return { answer: 'I swallowed the applause.', mood: 'cool' };
}

function reprise(game: GameState, pony: PonyId, topic: number): Interview {
  const n = game.wreck?.show?.bounces ?? 0;
  const rings = game.routine?.ringCount;
  const trick = game.routine?.elements.find((e) => e.clean)?.trick;
  switch (topic) {
    case 6:
      return aftershock(game);
    case 7:
      return sideshow(game);
    case 8:
      return {
        answer: trick ? replies.moves[trick] : 'My legs went sightseeing.',
        mood: 'doughnut',
      };
    case 9:
      return {
        answer: rings
          ? 'Caught a ring. Who’s the groom?'
          : 'I’m keeping my maiden name.',
        mood: 'cool',
      };
    case 10:
      return {
        answer:
          n >= 2
            ? n + ' bounces. Same bloody tooth.'
            : 'My face left a forwarding address.',
        mood: 'dizzy',
      };
    default:
      return punchline(game, pony, true);
  }
}

// Alternate the question each time. The common final shoe drop and the
// polka are real events but have no right to monopolise the microphone.
function feature(game: GameState, pony: PonyId, topic: number): Interview {
  switch (topic) {
    case 0:
      return floor(game, pony);
    case 1:
      return spent(game)
        ? { answer: replies.power[game.ability], mood: 'cool', act: 'power' }
        : { answer: 'I paid for the whole floor.', mood: 'cool' };
    case 2:
      return stunt(game);
    case 3:
      return punchline(game, pony);
    case 4:
      return { answer: replies.arrivals[game.landing], mood: 'doughnut' };
    case 5:
      return passengers(game);
    default:
      return reprise(game, pony, topic);
  }
}

function win(game: GameState, pony: PonyId): Interview {
  return {
    answer:
      game.bill?.boot?.clue === 'pilot'
        ? replies.culprit[pony]
        : replies.winners[pony],
    mood: 'cup',
    act: 'flags',
  };
}

function live(game: GameState, run: RunState, pony: PonyId): Interview {
  if (game.failed || run.status === 'lost' || run.status === 'briefing')
    return defeat(game, run, pony);
  if (run.status === 'won' && run.mode !== 'quick') return win(game, pony);
  const { leg, eventInLeg } = campaignStep(run);
  if (game.boss && game.bossHits)
    return { answer: scalps[game.world], mood: leg % 2 ? 'doughnut' : 'dizzy' };
  const topic =
    run.mode === 'quick' ? Math.max(0, game.round - 1) : 2 * leg + eventInLeg;
  return feature(game, pony, topic % 12);
}
