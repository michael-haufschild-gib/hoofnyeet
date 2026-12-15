/** Show the correction for the actual mistake, even if a late jump landed
 * on the far side of the trampoline with a spectacular cloud of feathers. */
export const JUMP_MISSES = {
  early: {
    winner: 'Gravity',
    label: 'TOO EARLY',
    title: 'Premature yeet.',
    hint: 'Wait for green. Jump as the needle reaches the middle.',
  },
  late: {
    winner: 'Earth',
    label: 'TOO LATE',
    title: 'Missed it by a horse.',
    hint: 'Jump sooner. Hit JUMP as soon as it goes green.',
  },
  post: {
    winner: 'Post',
    label: 'NO JUMP',
    title: 'Posts don’t bounce.',
    hint: 'Jump before you hit the trampoline. Press JUMP on green.',
  },
};

/** Cause of the missed launch, stored with the frame for replay. */
export type JumpMiss = keyof typeof JUMP_MISSES;
