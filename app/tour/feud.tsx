import type { CSSProperties } from 'react';
import type { RunState } from '@/lib/game/run';
import { campaignStep } from '@/lib/game/campaign';
import { HOME_TEAM } from '@/lib/game/catalogue/crew';
import type { WorldId } from '@/lib/game/content';
import { GRUDGES } from '@/lib/game/data/grudges';
import { FriendArt } from '../arcade/sticker';

/** Immediate starts after a perk skip the level card. Put its story
 * on the runway as well. Both routes use the same three-event leg. */
export function feud(run: RunState | null, world: WorldId) {
  if (!run || run.mode === 'quick' || run.contentVersion < 10) return;
  const { eventInLeg } = campaignStep(run);
  const story = GRUDGES[world];
  if (eventInLeg === 2)
    return { rival: true, line: story.threat, action: 'Wreck boss' };
  if (eventInLeg === 1)
    return { rival: false, line: story.evidence, action: 'Crash here' };
  return { rival: false, line: story.opening, action: 'Play here' };
}

/** The boss speaks for itself on the final day of each local feud. */
export function LocalCast({
  world,
  rival,
}: {
  world: WorldId;
  rival?: boolean;
}) {
  if (!rival) return <FriendArt id={HOME_TEAM[world]} />;
  const sticker: CSSProperties & { '--rival': string } = {
    '--rival': `url('/arcade/cards/rival-${world}.webp')`,
  };
  return (
    <i
      aria-hidden="true"
      className="crew-sticker route-rival"
      style={sticker}
    />
  );
}
