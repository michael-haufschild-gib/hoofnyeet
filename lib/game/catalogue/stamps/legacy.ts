import type { WorldId } from '../../content';

// Archived challenges use the original kick, call and stomp controls.
// Keep this copy separate so the current catalogue teaches only live moves.
const bounceTip = 'Use every kick. Bounce as the ring meets the centre.';
const recruitTip =
  'Call everyone. Bounce perfectly with an empty queue to recruit a volunteer.';

/** Controls and instructions for challenges published under the old rules. */
export const oldCrashTasks: Record<WorldId, { task: string; hint: string }> = {
  farm: {
    task: 'Call 1 guest and bounce perfectly',
    hint: 'Use your ability, then call a guest. ' + bounceTip,
  },
  candy: {
    task: 'Recruit a volunteer',
    hint: recruitTip,
  },
  carnival: {
    task: 'Dance a polka',
    hint: 'Bring a guest. Follow the two pad prompts to pair a call with a perfect bounce.',
  },
  office: {
    task: 'Make 3 calls and 2 perfect bounces',
    hint:
      'Catch 3 guests in the air. Call after using your ability. ' + bounceTip,
  },
  moon: {
    task: 'Make 3 calls and 4 perfect bounces',
    hint: 'Bring 3 guests. Call after using your ability. ' + bounceTip,
  },
  afterlife: {
    task: 'Bounce perfectly twice and stomp',
    hint: 'Spend kicks, ability and guests. After the last beat, stomp to the ground.',
  },
  reef: {
    task: 'Bounce perfectly twice',
    hint: bounceTip,
  },
  feast: {
    task: 'Make 2 calls and 1 perfect bounce',
    hint: 'Bring 2 guests. Call after using your ability. ' + bounceTip,
  },
  jurassic: {
    task: 'Bounce perfectly 3 times',
    hint: bounceTip,
  },
  opera: {
    task: 'Recruit a volunteer and bounce perfectly twice',
    hint: recruitTip,
  },
  gut: {
    task: 'Recruit 2 volunteers',
    hint: 'Call everyone, bounce perfectly, then call your volunteer and repeat.',
  },
  clock: {
    task: 'Bounce perfectly 5 times',
    hint: bounceTip,
  },
};
