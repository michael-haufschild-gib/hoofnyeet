import type { WorldId } from '../../content';
import {
  type CourseFeats,
  both,
  flap,
  guests,
  paidTask,
  rolls,
  sends,
  volunteers,
} from './readings';

/** Routes from the third and fourth circuits grade their newer boost receipts. */
export const LATER_CIRCUITS = {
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
  morgue: {
    flight: {
      title: 'Dead spin',
      task: 'Spin twice',
      hint: 'Two full turns. Knock on the drawer if you need help.',
      read: (s) => rolls(s, 2),
    },
    crash: { title: 'Defibrillator', ...paidTask(2) },
    boss: 'A cold reception',
  },
  flume: {
    flight: {
      title: 'No diving',
      task: 'Flap and catch a guest',
      hint: 'Flap once, spin for a rider. Either order. Don’t drink the water.',
      read: (s) => both(flap(s), guests(s, 1)),
    },
    crash: {
      title: 'Lifeguard on duty',
      task: 'Send a guest and boost',
      hint: 'Bounce a rider off the flume. BOOST the escape.',
      read: (s) => sends(s, 1, 1),
    },
    boss: 'Toast in the tub',
  },
  aviary: {
    flight: {
      title: 'Wake and beak',
      task: 'Catch 2 guests',
      hint: 'Roll through two gates. Peckham likes an audience.',
      read: (s) => guests(s, 2),
    },
    crash: { title: 'Burial at pee', ...paidTask(3) },
    boss: 'Bird of pray',
  },
  crypt: {
    flight: {
      title: 'Turn in your grave',
      task: 'Spin 3 times',
      hint: 'Keep rolling. You don’t need to do it in one go.',
      read: (s) => rolls(s, 3),
    },
    crash: {
      title: 'Probate',
      task: 'Send 2 guests and boost',
      hint: 'Recruit twice. Launch the mourners, then BOOST.',
      read: (s) => sends(s, 2, 1),
    },
    boss: 'Estate of shock',
  },
  noon: {
    flight: {
      title: 'Wing it, partner',
      task: 'Flap and spin twice',
      hint: 'Two spins. One flap. Pants optional.',
      read: (s) => both(rolls(s, 2), flap(s)),
    },
    crash: { title: 'High toot', ...paidTask(4) },
    boss: 'The Magnificent Severed',
  },
  nebula: {
    flight: {
      title: 'Eggs and legs',
      task: 'Catch 3 guests',
      hint: 'Catch three passengers. Gravity’s taking the morning off.',
      read: (s) => guests(s, 3),
    },
    crash: { title: 'Flippin’ pancakes', ...paidTask(5) },
    boss: 'A whisk worth taking',
  },
} satisfies Partial<Record<WorldId, CourseFeats>>;
