import { exportClip, incidentCard } from '@/lib/game/session/incident-output';
import { FreePlay } from '../quick/free-play';
import { LevelsPanel, UpgradesPanel } from './browse-panels';
import { ScrapbookPanel } from './scrapbook-panel';
import { ClipPanel } from './clip-panel';
import { SettingsPanel } from './settings-panel';
import { lazy, Suspense } from 'react';
import type { RemapTarget, SettingsTab } from './settings-panel';
import type { ControllerRef, PanelId, ShellActions } from '../screens/types';
import type { useClipExport } from '../screens/use-clip-export';
import type { IncidentShelf } from './use-incidents';
import type { ViewState } from '@/lib/game/controller';
import type { ReplacementChoice } from '../equipment-choice';
import '../quick/world-grid.css';
import '../quick/free-play.css';
import './settings.css';
import '../post/destinations.css';
import './scrapbook.css';
import './studio.css';

/** The state the dialog owns on behalf of whichever panel is showing. */
interface PanelState {
  panel: PanelId;
  open: boolean;
  replacement: ReplacementChoice | null;
  archive: IncidentShelf;
  settingsTab: SettingsTab;
  remap: RemapTarget;
  portraits: Record<string, string>;
  portraitError: string;
}

/** The writers and actions the panels call back into. */
interface PanelActions extends Pick<
  ShellActions,
  'open' | 'surprise' | 'takeUpgrade'
> {
  setPanel: (panel: PanelId) => void;
  setReplacement: (choice: ReplacementChoice | null) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  setRemap: (target: RemapTarget) => void;
  retryPortraits: () => void;
  close: () => void;
  finishClose: () => void;
  replacementFocus: () => HTMLElement | null;
}

/** Data shared by the modal shell and its menu contents. */
export interface DialogProps {
  view: ViewState;
  state: PanelState;
  actions: PanelActions;
  clipExport: ReturnType<typeof useClipExport>;
  controller: ControllerRef;
}

const Album = lazy(() =>
  import('../post/album').catch(() => ({ default: AlbumUnavailable })),
);

function AlbumUnavailable() {
  return (
    <p role="alert">
      Mail delayed. Check your connection and reload to open the stamp book.
      Your stamps are safe.
    </p>
  );
}

// Only this optional panel needs the writers. Supply them here so the
// button still opens its native audio context inside the original tap.
function ExportPanel({
  clipExport,
}: {
  clipExport: DialogProps['clipExport'];
}) {
  return (
    <ClipPanel
      clip={clipExport.clip}
      duration={clipExport.duration}
      progress={clipExport.progress}
      notice={clipExport.notice}
      portrait={clipExport.portrait}
      onPortrait={clipExport.setPortrait}
      clipLength={clipExport.clipLength}
      onClipLength={clipExport.setClipLength}
      captions={clipExport.captions}
      onCaptions={clipExport.setCaptions}
      canChallenge={clipExport.canChallenge}
      onChallenge={clipExport.challenge}
      onCancel={clipExport.cancel}
      onMakeClip={() => clipExport.makeClip(exportClip)}
      onShareVideo={clipExport.shareVideo}
      onSaveImage={() => clipExport.saveImage(incidentCard)}
    />
  );
}

function CoursePicker({
  state: { panel, open },
  view,
  actions,
  controller,
}: DialogProps) {
  return (
    <>
      {panel === 'free' && (
        <FreePlay
          ready={view.ready && open}
          onPlay={(world, ids) => {
            actions.close();
            void controller.current?.start(world, ids);
          }}
        />
      )}
      {panel === 'levels' && (
        <LevelsPanel
          ready={view.ready}
          onSurprise={() => {
            actions.close();
            actions.surprise();
          }}
          onPlay={(world) => {
            actions.close();
            void controller.current?.start(world);
          }}
        />
      )}
    </>
  );
}

function Collection({
  view,
  state,
  actions,
  clipExport,
  controller,
}: DialogProps) {
  if (state.panel === 'stamps')
    return (
      <Suspense fallback={<output>Sorting the post…</output>}>
        <Album
          view={view}
          onBack={() => actions.open('scrapbook')}
          onPlay={(world) => {
            actions.close();
            void controller.current?.start(world);
          }}
        />
      </Suspense>
    );
  if (state.panel !== 'scrapbook') return null;
  return (
    <ScrapbookPanel
      save={view.save}
      onStamps={() => actions.open('stamps')}
      archive={state.archive}
      onSelectIncident={(recording) => {
        clipExport.selectIncident(recording);
        actions.setPanel('clip');
      }}
    />
  );
}

/** Secondary menus share one download when the player opens any of them. */
export default function PanelContents(props: DialogProps) {
  const { view, state, actions, clipExport, controller } = props;
  const { panel } = state;
  return (
    <>
      <CoursePicker {...props} />
      {panel === 'upgrades' && <UpgradesPanel save={view.save} />}
      {panel === 'settings' && (
        <SettingsPanel
          save={view.save}
          wardrobe={view.wardrobe}
          tab={state.settingsTab}
          onSelectTab={actions.setSettingsTab}
          remap={state.remap}
          onRemap={actions.setRemap}
          portraits={state.portraits}
          portraitError={state.portraitError}
          onRetryPortrait={actions.retryPortraits}
          onScrapbook={() => actions.open('scrapbook')}
          controller={controller}
        />
      )}
      <Collection {...props} />
      {panel === 'clip' && <ExportPanel clipExport={clipExport} />}
    </>
  );
}
