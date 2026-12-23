import { DialogDescription, DialogTitle } from './game-modal';
import { WORLDS, DISASTER_COUNT } from '@/lib/game/content';
import type { SaveData } from '@/lib/game/storage';
import type { PanelId } from '../screens/types';
import type { SettingsTab } from './settings-panel';

const HEADINGS: Record<Exclude<PanelId, null>, string> = {
  daily: 'Daily Disaster',
  retire: 'Retire this tour?',
  help: 'How to play',
  settings: 'Settings',
  replacement: 'Replace a perk',
  clip: 'Share your yeet',
  free: 'Free play',
  levels: 'Choose a level',
  upgrades: 'Upgrades',
  scrapbook: 'Scrapbook',
  stamps: 'Stamp book',
};

/** The wardrobe shares the settings dialog, with its own name. */
function panelTitle(panel: PanelId, tab: SettingsTab) {
  if (panel === 'settings' && tab === 'wardrobe') return 'Pony & hats';
  return HEADINGS[panel ?? 'scrapbook'];
}

/** Screen-reader description for the open panel. */
function panelDescription(panel: PanelId, save: SaveData) {
  if (panel === 'stamps')
    return 'Choose a world and a stamp to see how to earn it.';
  if (panel === 'help')
    return 'Run, jump and yeet Buttercup with three controls.';
  if (panel === 'daily')
    return 'Continue your saved daily run or start today’s course.';
  if (panel === 'settings') {
    return 'Dress for the job. Reassign the buttons. Negotiate with gravity.';
  }
  if (panel === 'replacement') {
    return 'Choose one equipped perk to replace. Your build stays unchanged until you choose.';
  }
  if (panel === 'clip') {
    return 'Your actual recorded disaster, with sound. Nothing is uploaded automatically.';
  }
  if (panel === 'free')
    return 'Choose a scene, a power and up to three perks. Your tour stays saved.';
  if (panel === 'levels') {
    return `Quick play in any of the ${WORLDS.length} worlds. Your tour stays saved.`;
  }
  if (panel === 'upgrades') {
    return 'Win tour events to choose upgrades. Your power fires on impact. Perks work automatically.';
  }
  return `${save.rounds} attempts. ${save.wins} completed tours. ${save.discoveries.length}/${DISASTER_COUNT} discoveries. Saved on this device.`;
}

/** Title and screen-reader description for whichever panel the dialog holds. */
export function DialogHeading({
  panel,
  tab,
  save,
}: {
  panel: PanelId;
  tab: SettingsTab;
  save: SaveData;
}) {
  return (
    <div className="dialog-heading">
      <DialogTitle>{panelTitle(panel, tab)}</DialogTitle>
      {panel !== 'retire' && (
        <DialogDescription className="sr-only">
          {panelDescription(panel, save)}
        </DialogDescription>
      )}
    </div>
  );
}

/** Extra classes the dialog shell needs for the panel it is showing. */
export function dialogClassName(panel: PanelId, reduced = false) {
  // Base UI mounts the popup outside the page's reduced-motion subtree.
  const motion = reduced ? ' reduced-motion' : '';
  const clip = panel === 'clip' ? 'clip-dialog' : '';
  const browse =
    panel === 'levels' || panel === 'upgrades' ? 'browse-dialog' : '';
  const equipment = panel === 'replacement' ? 'equipment-dialog' : '';
  if (panel === 'free')
    return 'horse-dialog browse-dialog panel-levels panel-free' + motion;
  return `horse-dialog panel-${panel} ${clip} ${browse} ${equipment}${motion}`;
}
