import type { WorldId } from '../content';

interface Grudge {
  opening: string;
  evidence: string;
  threat: string;
  defeat: string;
}

/** The three briefings set up each opponent's physical reversal. The
 * last line belongs to the broken machine, even if the horse still loses. */
export const GRUDGES: Record<WorldId, Grudge> = {
  farm: {
    opening: 'Eggatha’s lost her cock.',
    evidence: 'The baler’s crowing at dawn.',
    threat: '“I’ve never swallowed a cock.”',
    defeat: 'COCK FOUND. SOME ASSEMBLY REQUIRED.',
  },
  candy: {
    opening: 'Porkchop’s having a birthday.',
    evidence: 'The cake’s eaten the guests.',
    threat: '“Go on, birthday boy. Blow me.”',
    defeat: 'MAKE A FUCKING WISH.',
  },
  carnival: {
    opening: 'Sir Flaps plays by ear.',
    evidence: 'He’s got a bucket of them.',
    threat: '“I know the brown note.”',
    defeat: 'A MINOR HEAD INJURY.',
  },
  office: {
    opening: 'Honcho’s applying for sick leave.',
    evidence: 'HR wants a sample of the sick.',
    threat: '“Have you tried being less dead?”',
    defeat: 'YOUR ARSE IS NOW REDUNDANT.',
  },
  moon: {
    opening: 'Moonique reported a milk theft.',
    evidence: 'It went straight up. Every drop.',
    threat: '“In the event of a crash…”',
    defeat: 'DEPLOY EMERGENCY TITS.',
  },
  afterlife: {
    opening: 'St. Quack drowned in a puddle.',
    evidence: 'Somebody held his head under.',
    threat: '“No running. No breathing.”',
    defeat: 'KEEP YOUR HEAD ABOVE WATER.',
  },
  reef: {
    opening: 'Siren pulled the royal chain.',
    evidence: 'The bog yelled “MIND MY BALLS!”',
    threat: '“One does not wipe oneself.”',
    defeat: 'THE KING IS DEAD. FLUSH TWICE.',
  },
  feast: {
    opening: 'Gravy’s missing family dinner.',
    evidence: 'He was meant to go on it.',
    threat: '“Would you care for a leg?”',
    defeat: 'THE PARSLEY SURVIVED.',
  },
  jurassic: {
    opening: 'Hamlet dug up some bacon.',
    evidence: 'The bacon dug up Hamlet.',
    threat: '“I’m a protected species.”',
    defeat: 'NOW AVAILABLE BY THE SLICE.',
  },
  opera: {
    opening: 'Vibrato booked a private box.',
    evidence: 'The tenor came in it.',
    threat: '“I’ll go on all bloody night.”',
    defeat: 'SIDE B. FURTHER SCREAMING.',
  },
  gut: {
    opening: 'Friar Fizz swallowed a relic.',
    evidence: 'It absolved him on the way out.',
    threat: '“Bless me, for I have shat.”',
    defeat: 'THE POPE HAS PASSED. PAINFULLY.',
  },
  clock: {
    opening: 'Snooze set an alarm for Tuesday.',
    evidence: 'It rang last Thursday.',
    threat: '“Try hitting snooze again.”',
    defeat: 'BOTH BELLS. RIGHT IN THE FACE.',
  },
  glue: {
    opening: 'Tacky saluted the Colonel.',
    evidence: 'His hand’s still on his forehead.',
    threat: '“You will stick to my orders!”',
    defeat: 'THE COLONEL HAS COME UNSTUCK.',
  },
  chapel: {
    opening: 'Pall Bear caught the bouquet.',
    evidence: 'He’s husband eight this week.',
    threat: '“Till death. About six seconds.”',
    defeat: 'SHE’S WIDOWED HERSELF.',
  },
  vault: {
    opening: 'Gordon Bleech owes three pints.',
    evidence: 'Interest is a kidney a day.',
    threat: '“I’ll take it out of your neck.”',
    defeat: 'YOUR ASSETS HAVE BEEN LIQUIDATED.',
  },
  radio: {
    opening: 'Polly Unsure took a request.',
    evidence: 'It was a ransom demand.',
    threat: '“I’m putting my face on vinyl.”',
    defeat: 'THE COCK IS STUCK ON REPEAT.',
  },
  hatchery: {
    opening: 'Toe Jam found an egg in a boot.',
    evidence: 'The fucking thing kicked back.',
    threat: '“There’s nobody in this boot.”',
    defeat: 'OCCUPANT EVICTED VIA TOE.',
  },
  uranus: {
    opening: 'Major Wipe found a second moon.',
    evidence: 'It’s still attached.',
    threat: '“Behold my magnificent planet.”',
    defeat: 'THE PLANET IS MOSTLY SWEETCORN.',
  },
  morgue: {
    opening: 'Chill Bill found a pulse.',
    evidence: 'It’s in the ice cream.',
    threat: '“I signed your certificate yesterday.”',
    defeat: 'THE DOC’S BEEN PUT ON ICE.',
  },
  flume: {
    opening: 'Sir Suds closed the flume.',
    evidence: 'Someone’s buttered the handrail.',
    threat: '“One setting. Cremated.”',
    defeat: 'AND THAT’S HOW YOU MAKE FRENCH TOAST.',
  },
  aviary: {
    opening: 'Peckham booked the funeral.',
    evidence: 'He ticked the lunch option twice.',
    threat: '“I’ve already picked out a statue.”',
    defeat: 'SHE’S SHAT ON HER OWN MEMORIAL.',
  },
  crypt: {
    opening: 'Uncle Wisp’s contesting the will.',
    evidence: 'He wants his body back.',
    threat: '“Every inch of her belongs to me.”',
    defeat: 'THE WORM’S BEEN CUT OUT OF THE WILL.',
  },
  noon: {
    opening: 'Dusty Balls came for the reward.',
    evidence: 'Dead or passing wind.',
    threat: '“This town ain’t big enough for that arse.”',
    defeat: 'THE WEST HAS BEEN WIND.',
  },
  nebula: {
    opening: 'Jean Flake cracked a planet.',
    evidence: 'The goo’s still coming out.',
    threat: '“Purée for your sins.”',
    defeat: 'THE BLENDER’S GOT ITS TITS IN A WHISK.',
  },
};
