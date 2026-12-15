import { useState } from 'react';
import { useIncidents } from '../panels/use-incidents';
import type { ReplacementChoice } from '../equipment-choice';
import type { RemapTarget, SettingsTab } from '../panels/settings-panel';
import type { PanelId } from './types';

/** A single opening of the popup owns its archive, including pending reads. */
interface Popup {
  panel: PanelId;
  open: boolean;
}

/**
 * The modal state the page owns. `panel` outlives `open` by one exit
 * animation, because Base UI keeps the popup mounted while it plays.
 */
export function usePanelState() {
  const [popup, setPopup] = useState<Popup>({
    panel: null,
    open: false,
  });
  const [replacement, setReplacement] = useState<ReplacementChoice | null>(
    null,
  );
  const [remap, setRemap] = useState<RemapTarget>(null);
  const [tab, setTab] = useState<SettingsTab>('controls');

  const archive = useIncidents();

  function setPanel(panel: PanelId) {
    setPopup({ panel, open: panel !== null });
    if (panel === 'scrapbook') void archive.refresh();
    else archive.cancel();
  }

  function close() {
    archive.cancel();
    setPopup((current) => ({ ...current, open: false }));
  }

  return {
    ...popup,
    setPanel,
    archive,
    close,
    replacement,
    setReplacement,
    remap,
    setRemap,
    tab,
    setTab,
  };
}

/** The shape `usePanelState` returns, threaded through the dialog tree. */
export type PanelStateStore = ReturnType<typeof usePanelState>;
