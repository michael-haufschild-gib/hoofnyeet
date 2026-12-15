import type { PonyId } from '@/lib/game/catalogue/cosmetics';
import { CREW } from '@/lib/game/catalogue/crew';
import type { GameState } from '@/lib/game/simulation';

type Mood = 'cool' | 'cup' | 'dizzy' | 'doughnut';

// A reporter may be foolish enough to ask about the publicity still.
const captions: Record<PonyId, Record<Mood, readonly string[]>> = {
  buttercup: {
    cup: [
      'I’d like to thank my legs.',
      'Both camps have sent a representative.',
    ],
    cool: ['Yes, they’re prescription.', 'I’m legally blind with confidence.'],
    dizzy: ['Lovely to meet all four of you.', 'Which one is the floor?'],
    doughnut: ['Don’t cut me out.', 'I’m the filling.'],
  },
  bubblegum: {
    cup: ['Engrave it here, please.', 'Ouch. On the CUP.'],
    cool: ['Strawberry. With a straw.', 'It was a carrot before the crash.'],
    dizzy: ['Please don’t pop it.', 'It took me three weeks to inflate.'],
    doughnut: ['Do I have something on my face?', 'Is it structural?'],
  },
  pistachio: {
    cup: ['The cup ran off.', 'It’s doing rather well in the 400.'],
    cool: ['The moustache is mine.', 'The cloud may keep the receipt.'],
    dizzy: ['I count six legs.', 'The middle two are a courtesy pair.'],
    doughnut: [
      'The jelly is still moving.',
      'I’m told that counts as distance.',
    ],
  },
  midnight: {
    cup: ['Just five more metres.', 'I’ve set the alarm for Tuesday.'],
    cool: ['Shh. He’s a very light sleeper.', 'Once a month he gets full.'],
    dizzy: [
      'It started as a pillow fight.',
      'I should have checked for bricks.',
    ],
    doughnut: ['I only came for the film.', 'Could you rewind my face?'],
  },
};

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

/** No sheet transfer during gameplay. Ask for one finished portrait here. */
export function publicityStill(
  game: GameState,
  champion: boolean,
  pony: PonyId,
) {
  const role = pony === 'buttercup' ? 'curtain' : 'curtain-' + pony;
  const mood = expression(game, champion);
  return {
    src: '/arcade/' + role + '-' + mood + '.webp',
    comments: captions[pony][mood],
  };
}

function expression(game: GameState, champion: boolean): Mood {
  if (game.failed) return 'dizzy';
  if (champion) return 'cup';
  if (game.world === 'candy') return 'doughnut';
  return game.wreck?.show?.stomp || game.flips >= 4 ? 'cool' : 'dizzy';
}
