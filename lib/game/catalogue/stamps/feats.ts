import type { WorldId } from '../../content';
import type { GameState } from '../../game-state';

import {
  count,
  type Reading,
  landed,
  rolls,
  flap,
  guests,
  bounces,
  bring,
  sends,
  volunteers,
  boostTask,
  paidTask,
  both,
} from './readings';

interface Feat {
  title: string;
  task: string;
  hint: string;
  read: (game: GameState) => Reading;
}

/** Each course teaches one airborne choice and one wreck move. The boss
 * combines the same two receipts, independently of the visiting cast. */
export const FEATS: Record<
  WorldId,
  { flight: Feat; crash: Feat & { paidBounces?: number }; boss: string }
> = {
  farm: {
    flight: {
      title: 'Grade A eggs',
      task: 'Catch a guest',
      hint: 'Spin for a passenger. Eggatha rides yolk out.',
      read: (s) => guests(s, 1),
    },
    crash: {
      title: 'Free range',
      task: 'Send a guest and boost',
      hint: 'Catch a guest. Bounce to launch them. BOOST the getaway.',
      read: (s) => sends(s, 1, 1),
    },
    boss: 'Crop dusted',
  },
  candy: {
    flight: {
      title: 'Swiss roll',
      task: 'Spin twice',
      hint: 'Two full turns in the air. Keep going until the filling leaks.',
      read: (s) => rolls(s, 2),
    },
    crash: {
      title: 'Fresh meat',
      task: 'Recruit a volunteer and boost',
      hint: 'Bounce once per guest, then once more to recruit a volunteer. BOOST after a bounce.',
      read: (s) => volunteers(s, 1),
    },
    boss: 'Tooth fairy',
  },
  carnival: {
    flight: {
      title: 'Three-ring circus',
      task: 'Catch 3 guests',
      hint: 'Spin to pack 3 guests onto one horse. Miss one? Take the next idiot.',
      read: (s) => guests(s, 3),
    },
    crash: {
      title: 'Ankle biter',
      task: 'Start a polka and boost',
      hint: 'Catch a guest in flight. Bounce with them to start a polka. BOOST after a bounce.',
      read: (s) =>
        bring(s, 1) ?? {
          done: !!s.wreck?.show?.polka,
          label: 'Polka',
          blocked: landed(s) && !s.wreck?.show?.waiting.length,
        },
    },
    boss: 'Joint custody',
  },
  office: {
    flight: {
      title: 'In triplicate',
      task: 'Flap and spin twice',
      hint: 'One flap and two full spins. Any order. HR can sort the pieces.',
      read: (s) => {
        if (Object.keys(s.routine?.counts ?? {}).length >= 3)
          return { done: true, label: '3 tricks' };
        return both(rolls(s, 2), flap(s));
      },
    },
    crash: {
      title: 'Mandatory fun',
      task: 'Send 3 guests and boost',
      hint: 'Catch 3 guests. Bounce to send each one, then BOOST.',
      read: (s) => sends(s, 3, 2),
    },
    boss: 'Severance pay',
  },
  moon: {
    flight: {
      title: 'Milky Way',
      task: 'Catch 4 guests',
      hint: 'Flap for airtime. Keep spinning to fill the milk float.',
      read: (s) => guests(s, 4),
    },
    crash: {
      title: 'Cheese board',
      paidBounces: 4,
      task: 'Send 3 and boost 4 bounces',
      hint: 'Bounce to launch 3 riders. BOOST 4 bounces in one go or in bursts.',
      read: (s) => sends(s, 3, 4),
    },
    boss: 'Udder eclipse',
  },
  afterlife: {
    flight: {
      title: 'Downward spiral',
      task: 'Flap and catch a guest',
      hint: 'Flap once and spin for a passenger. Drag somebody to hell with you.',
      read: (s) => {
        if (s.routine?.counts.spiral)
          return { done: true, label: 'Death spiral' };
        return both(guests(s, 1), flap(s));
      },
    },
    crash: {
      title: 'Late checkout',
      paidBounces: 2,
      task: 'Boost 2 bounces',
      hint: 'Bounce twice. BOOST them together or separately. Death can wait.',
      read: (s) => bounces(s, 2),
    },
    boss: 'Death warmed up',
  },
  reef: {
    flight: {
      title: 'Plug the leak',
      task: 'Catch 3 or bring 1 with a spare flap',
      hint: 'Keep spinning to board 3. One guest with a spare flap at impact works too.',
      read: (s) => {
        if (landed(s) && s.flaps > 0) return guests(s, 1);
        return guests(s, 3);
      },
    },
    crash: {
      title: 'Double flush',
      ...boostTask(2),
      read: (s) => bounces(s, 2),
    },
    boss: 'Royal pain',
  },
  feast: {
    flight: {
      title: 'Plus one',
      task: 'Catch 2 guests',
      hint: 'Spin to pick up two dinner guests. You’re the main course.',
      read: (s) => guests(s, 2),
    },
    crash: {
      title: 'Room service',
      task: 'Send 2 guests and boost twice',
      hint: 'Catch 2 guests. Bounce twice. BOOST after each or reach bounces 6 and 10.',
      read: (s) => sends(s, 2, 1),
    },
    boss: 'Stuffed again',
  },
  jurassic: {
    flight: {
      title: 'Pigs in blankets',
      task: 'Spin 3 times',
      hint: 'Do three full spins. Extra turns make the crackling crispier.',
      read: (s) => rolls(s, 3),
    },
    crash: {
      title: 'Pork crackling',
      ...boostTask(3),
      read: (s) => bounces(s, 3),
    },
    boss: 'Mass ex-stink-tion',
  },
  opera: {
    flight: {
      title: 'Break a leg',
      task: 'Flap and spin',
      hint: 'One flap. One full spin. Either order. Take a bow with your teeth.',
      read: (s) => {
        const turn = rolls(s, 1);
        if (!turn.done || (landed(s) && s.landing === 'ballet')) return turn;
        return flap(s);
      },
    },
    crash: {
      title: 'Understudy',
      task: 'Bounce twice with a volunteer and boost',
      hint: 'Bounce at least twice, including once with no guests left. BOOST after a bounce.',
      read: (s) => both(volunteers(s, 1), bounces(s, 2)),
    },
    boss: 'Bleat the odds',
  },
  gut: {
    flight: {
      title: 'Hold it in',
      task: 'Spin and catch a guest',
      hint: 'Spin for a passenger. One full turn gets the bowels moving.',
      read: (s) => both(rolls(s, 1), guests(s, 1)),
    },
    crash: {
      title: 'Second helping',
      task: 'Recruit 2 volunteers and boost',
      hint: 'Send everyone, then bounce twice with no guests left. BOOST after a bounce.',
      read: (s) => volunteers(s, 2),
    },
    boss: 'Holy roller',
  },
  clock: {
    flight: {
      title: 'Rude awakening',
      task: 'Honk and catch a guest',
      hint: 'Spin for a guest. Use up your flaps and tap again to honk. Any order.',
      read: (s) => {
        const caught = guests(s, 1);
        if (!caught.done || s.crew?.rang) return caught;
        return count(Number((s.crew?.honkAt ?? -1) >= 0), 1, 'honk');
      },
    },
    crash: {
      title: 'Five more minutes',
      paidBounces: 6,
      task: 'Boost 6 bounces',
      hint: 'Bounce 6 times. BOOST along the way or let the sixth fire the lot.',
      read: (s) => bounces(s, 6),
    },
    boss: 'Cuckoo coup',
  },
  glue: {
    flight: {
      title: 'Rubber cement',
      task: 'Spin twice',
      hint: 'Two turns roll you into one convenient lump.',
      read: (s) => rolls(s, 2),
    },
    crash: {
      title: 'Peel here',
      task: 'Send 2 guests and boost',
      hint: 'Spin for two riders. Bounce them off. BOOST or leave it to the shoe.',
      read: (s) => sends(s, 2, 2),
    },
    boss: 'Stuck for life',
  },
  chapel: {
    flight: {
      title: 'Till bits do us part',
      task: 'Flap and catch a guest',
      hint: 'Flap once. Spin for a witness. Either order.',
      read: (s) => both(guests(s, 1), flap(s)),
    },
    crash: {
      title: 'His and hearse',
      ...paidTask(2),
    },
    boss: 'Just buried',
  },
  vault: {
    flight: {
      title: 'The inside man',
      task: 'Spin twice and catch a guest',
      hint: 'Get a getaway driver. Two spins should knock one loose.',
      read: (s) => both(rolls(s, 2), guests(s, 1)),
    },
    crash: {
      title: 'Overdrawn',
      paidBounces: 3,
      task: 'Send 1 and boost 3 bounces',
      hint: 'Bring a rider. Bounce 3 times. BOOST what you can. The shoe takes the rest.',
      read: (s) => sends(s, 1, 3),
    },
    boss: 'Pints of interest',
  },
  radio: {
    flight: {
      title: 'Two for the show',
      task: 'Catch 2 guests',
      hint: 'Spin until two idiots join your breakfast show.',
      read: (s) => guests(s, 2),
    },
    crash: {
      title: 'First caller',
      task: 'Recruit a volunteer and boost',
      hint: 'Bounce your riders off, then again for a volunteer. Hit BOOST.',
      read: (s) => volunteers(s, 1),
    },
    boss: 'Offensive content',
  },
  hatchery: {
    flight: {
      title: 'Breech delivery',
      task: 'Flap and spin twice',
      hint: 'Flap once, spin twice. Either order. If it pecks back, push harder.',
      read: (s) => both(rolls(s, 2), flap(s)),
    },
    crash: {
      title: 'Incubator trauma',
      ...paidTask(4),
    },
    boss: 'Big little bastard',
  },
  uranus: {
    flight: {
      title: 'Orbital blockage',
      task: 'Spin 3 times',
      hint: 'Unscrew the planet. Three whole spins. Either way up at impact.',
      read: (s) => rolls(s, 3),
    },
    crash: {
      title: 'Five cheek salute',
      ...paidTask(5),
    },
    boss: 'The second Big Bang',
  },
};
