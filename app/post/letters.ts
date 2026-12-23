import type { WorldId } from '@/lib/game/content';
import { STAMP_KINDS, type StampCard } from '@/lib/game/catalogue/mastery';

// Field reports from the backs of the stamps. Each one is illustrated.
const post: Record<WorldId, readonly [string, string, string]> = {
  farm: [
    'Mum says I have my father’s eye. He’d like it back.',
    'I crossed the road. The rest of me took a taxi.',
    'The wings are decorative. The beans are essential.',
  ],
  candy: [
    'A Swiss roll with a Spanish passport. Keep walking.',
    'Please excuse my handwriting. I’m using my last rib.',
    'She left a pound under my pillow. Of what, I shan’t say.',
  ],
  carnival: [
    'The act was much easier before the divorce.',
    'Please return the foot. It came with a matching foot.',
    'He swears he sawed her in half. I counted thirds.',
  ],
  office: [
    'Blink once for yes. Keep the pink copies.',
    'Your appeal has been printed on the inside of your trousers.',
    'Management regrets to announce that I’ve sprung a leak.',
  ],
  moon: [
    'Small step for man. Quite a drop for a pint of milk.',
    'These are my speed holes. The screaming holes are round the back.',
    'The ring went on fine. It’s getting the planet off.',
  ],
  afterlife: [
    'My ghost is stuck in the bag. Send a second vacuum.',
    'Ring once for service. Twice for a small funeral.',
    'Popped up at my own wake. Bit of a turn for Mother.',
  ],
  reef: [
    'If anyone asks, this was my face before the plunger.',
    'Having a lovely time. Wish you were h— GLUG.',
    'The crown fits. I have reservations about the throne.',
  ],
  feast: [
    'My plus one lives in the olive. His plus one lives in me.',
    'Table for eight. One chair.',
    'I was stuffed when I got here. Then dinner arrived.',
  ],
  jurassic: [
    'Dreamt I was bacon. Woke up with a queue.',
    'The volcano is vegetarian. Nobody’s told the volcano.',
    'The first extinction was a cough. This one feels lower.',
  ],
  opera: [
    'Break a leg, they said. That was the understudy.',
    'The chicken has asked for a quieter skull.',
    'His high C is now a listed cause of death.',
  ],
  gut: [
    'Held it for the whole recital. There was an encore.',
    'The first doughnut was for me. The second was also for me.',
    'I’m at the end of my roll. Send reinforcements.',
  ],
  clock: [
    'I regret fitting the alarm with a second throat.',
    'Wake me in five. No, the other five.',
    'At the third stroke, the time will be mostly feathers.',
  ],
  glue: [
    'I licked the stamp. Post the whole bloody lizard.',
    'Dad always said we’d stick together. He’s on my arse.',
    'For gallantry in the field. For ingredients, peel here.',
  ],
  chapel: [
    'He got down on one knee. I’m still holding the rest.',
    'We saved you a slice of Uncle Colin.',
    'Till death do us part took fucking ages. I helped.',
  ],
  vault: [
    'They said I’d earn interest. So far it’s a leech.',
    'I know the combination. It’s still beating.',
    'I went in to give blood. He asked whose. Awkward.',
  ],
  radio: [
    'Caller, you’re live. Christ, that’s a first.',
    'Found Gran’s teeth. They’re playing the B-side.',
    'That was my last single. The next one’s a double yolker.',
  ],
  hatchery: [
    'I’ve hatched a sock. The father’s gone through the wash.',
    'The midwife says push. The spur says fuck off.',
    'Six hours in labour and the bastard came out laced.',
  ],
  uranus: [
    'One small wipe for man. I’m going to need a bigger roll.',
    'Just passed Saturn. Haven’t eaten corn in years.',
    'He’s got his father’s arse. Both cheeks are in orbit.',
  ],
  morgue: [
    'There’s a tag on my toe. It says best before yesterday.',
    'They’ve jump-started my left tit.',
    'I got a second opinion. That one’s dead too.',
  ],
  flume: [
    'They heat the pool with a toaster. The ducks are medium rare.',
    'All I wanted was a little dip. They served me with crackers.',
    'The toaster popped. I went down to get the other half.',
  ],
  aviary: [
    'My ashes are scattered. Half the flock has indigestion.',
    'They’ve named a statue after me. Keep your beak shut.',
    'I’m taking a shit on the dove’s car. Fair’s fair.',
  ],
  crypt: [
    'The dead are turning. I showed them how.',
    'You know that skeleton in the cupboard? He’s asking for you.',
    'I left you the house. You’ll need a shovel.',
  ],
  noon: [
    'A bandit stole my trousers. He’s brought them back.',
    'It’s beans again. I’ve drawn a crowd.',
    'The sheriff’s frozen stiff. At least he died hard.',
  ],
  nebula: [
    'The galaxy smells like hot toast. I’m naked and covered in butter.',
    'Tell Gran I found her whisk. Don’t tell her where.',
    'Planet saved. Moon poached. Fork still missing.',
  ],
};

/** The postmarks keep their captions when the route order changes. */
export function postscript(card: StampCard) {
  const text = post[card.world][STAMP_KINDS.indexOf(card.kind)];
  if (!text) throw new Error('Missing letter for ' + card.id);
  return text;
}
