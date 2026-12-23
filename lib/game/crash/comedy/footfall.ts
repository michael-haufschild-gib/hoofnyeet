import type { LastStomp } from '../../catalogue/crash-show';
import type { GameState } from '../../game-state';
import type { CarnageLog } from '../log';
import type { AudioId } from '../../catalogue/audio-assets';
import { clueAt } from '../../catalogue/crowd-goals';
import { bootSounds, responseAt } from '../../catalogue/shoes/footwear';

// Jelly and soft tissue burst. Machinery belches. The balloon pony,
// operatic larynx and their rubbery relatives get the highest squeak.
const surprise = {
  farm: 'giblet-squeak',
  candy: 'giblet-pop',
  carnival: 'giblet-squeak',
  office: 'giblet-burp',
  moon: 'giblet-burp',
  afterlife: 'giblet-squeak',
  reef: 'giblet-burp',
  feast: 'giblet-pop',
  jurassic: 'giblet-burp',
  opera: 'giblet-squeak',
  gut: 'giblet-pop',
  clock: 'giblet-burp',
  glue: 'giblet-pop',
  chapel: 'giblet-squeak',
  vault: 'giblet-pop',
  radio: 'giblet-burp',
  hatchery: 'giblet-squeak',
  uranus: 'giblet-pop',
  morgue: 'giblet-burp',
  flume: 'giblet-pop',
  aviary: 'giblet-squeak',
  crypt: 'giblet-pop',
  noon: 'giblet-burp',
  nebula: 'giblet-squeak',
} as const satisfies Record<GameState['world'], AudioId>;

/** The recoil owns its own recorded beat after hit-stop. On the normal
 * 1.48× rollout the 140 ms attack crests at 0.38 s of crash time. Keep
 * its id out of the collision sequence that seeds the remaining debris. */
export function spitUp(
  s: GameState | undefined,
  log: CarnageLog,
  time: number,
  strike: NonNullable<LastStomp['strike']>,
) {
  if (!s) return;
  const version = s.contentVersion ?? 0;
  if (s.failed || s.jumpMiss || version < 10) return;
  const wait = version === 10 ? 0.17 : responseAt(s.world, s.wildFoot);
  if (time < strike.at + wait) return;
  if (log.done('giblet')) return;
  log.mark('giblet');
  if (clueAt(s)) return;
  log.events.push({
    id: s.round + '-giblet',
    kind: 'crunch',
    foley: true,
    time,
    x: strike.x,
    y: strike.y,
    value: 0.79 + 0.14 * strike.energy,
    sound:
      version === 10 ? surprise[s.world] : bootSounds(s.world, s.wildFoot)[1],
  });
}

/** Replace the supported wallop at crash time `at` in seconds. Suppress
 * coincident boot sounds while retaining the contact and its hit-stop. */
export function footfall(log: CarnageLog, game: GameState, at: number) {
  const guest = game.failed || game.jumpMiss ? undefined : game.wildFoot;
  const [lead] = bootSounds(game.world, guest);
  const hit = log.events[log.events.length - 1];
  if (hit?.sound !== 'wallop' || hit.time !== at) return;
  hit.footstep = lead;
  for (const event of log.events) {
    if (event.time === at && event.carnage?.contact?.boot)
      event.footstep = 'silent';
  }
}
