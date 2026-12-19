import type { WorldId } from '../../content';
import type { GameState } from '../../game-state';

// The old pads change from kick to bounce and from ability to call.
// Count the real extra press, including a fumble on the old timing ring.
const extraKick = {
  task: 'Spend every kick and tap again',
  hint: 'Use up the kicks. Hit BOUNCE again, even if the horse is in bits.',
  calls: 0,
};
const guestKick = {
  task: 'Call a guest and keep kicking',
  hint: 'Use your ability, then call a guest. Keep tapping past the last kick.',
  calls: 1,
};
const parade = {
  task: 'Make 3 calls and keep kicking',
  hint: 'Catch 3 guests. Use your ability and call them. Tap past the last kick.',
  calls: 3,
};

const feast = {
  task: 'Make 2 calls and keep kicking',
  hint: 'Bring 2 guests. Use your ability and call them. Tap past the last kick.',
  calls: 2,
};

/** Archived invitations use the extra kick unless a leg also asks for calls. */
export function oldCrashTask(world: WorldId) {
  if (world === 'farm' || world === 'carnival' || world === 'gut')
    return guestKick;
  if (world === 'office' || world === 'moon') return parade;
  return world === 'feast' ? feast : extraKick;
}

/** Keep the old guest deliveries. A perfect rebound and an early tap both count. */
export function oldCrashProgress(world: WorldId, game: GameState) {
  const { calls } = oldCrashTask(world);
  const show = game.wreck?.show;
  const flying = game.phase === 'flight';
  const n = flying ? game.crew?.team.length : show?.calls;
  if ((n ?? 0) < calls)
    return {
      done: false,
      label: (n ?? 0) + '/' + calls + (flying ? ' aboard' : ' called'),
    };
  const done = !!(show?.lastTap || show?.bounces);
  return { done, label: done ? 'Extra kick' : 'Keep kicking' };
}
