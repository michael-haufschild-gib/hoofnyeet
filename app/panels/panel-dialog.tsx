import { FreePlay } from '../quick/free-play';
import { lazy, Suspense, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
} from '@/components/ui/dialog';
import { CAMPAIGNS, campaignOf } from '@/lib/game/campaign';
import { savedRun } from '@/lib/game/session/checkpoints';
import { DailyPanel } from './daily-panel';
import { HelpPanel } from './help-panel';
import { DialogHeading, dialogClassName } from './dialog-heading';
import { LevelsPanel, UpgradesPanel } from './browse-panels';
import {
  SettingsPanel,
  type RemapTarget,
  type SettingsTab,
} from './settings-panel';
import { ScrapbookPanel } from './scrapbook-panel';
import { ClipPanel } from './clip-panel';
import { EquipmentChoice, type ReplacementChoice } from '../equipment-choice';
import { avoidRepeatedSubmit } from '../screens/shell-actions';
import type { ControllerRef, PanelId } from '../screens/types';
import type { useClipExport } from '../screens/use-clip-export';
import type { IncidentShelf } from './use-incidents';
import type { ViewState } from '@/lib/game/controller';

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

/** The state the dialog owns on behalf of whichever panel is showing. */
export interface PanelState {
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
export interface PanelActions {
  setPanel: (panel: PanelId) => void;
  setReplacement: (choice: ReplacementChoice | null) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  setRemap: (target: RemapTarget) => void;
  retryPortraits: () => void;
  surprise: () => void;
  close: () => void;
  finishClose: () => void;
  open: (panel: PanelId) => void;
  takeUpgrade: (id: string, replace?: string) => void;
  replacementFocus: () => HTMLElement | null;
}

interface DialogProps {
  view: ViewState;
  state: PanelState;
  actions: PanelActions;
  clipExport: ReturnType<typeof useClipExport>;
  controller: ControllerRef;
}

function ExportPanel({
  clipExport,
}: {
  clipExport: ReturnType<typeof useClipExport>;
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
      onMakeClip={clipExport.makeClip}
      onShareVideo={clipExport.shareVideo}
      onSaveImage={clipExport.saveImage}
    />
  );
}

// Only the checkpoint on the original slip can be retired. Keep its details
// during the exit animation, even once a new briefing is underneath.
function RetireTour({ view, state, actions, controller }: DialogProps) {
  const [tour] = useState(() => savedRun(view.save, 'tour'));
  const changed = !tour || (state.open && tour !== savedRun(view.save, 'tour'));
  const campaign = tour && CAMPAIGNS[campaignOf(tour)];
  return (
    <>
      <DialogDescription>
        {tour && campaign && (
          <span className="retire-score">
            {campaign.name} · {tour.stage + Number(tour.status === 'pitstop')}{' '}
            of {campaign.events} cleared ·{' '}
            <span>{tour.score.toLocaleString()} points</span>
          </span>
        )}
        {changed
          ? 'Your saved tour changed. Close this slip to check it.'
          : 'Starting over erases this tour and its perks. Hats and records stay.'}
      </DialogDescription>
      <p className="retire-note">The horse has asked for a solicitor.</p>
      <div className="retire-actions">
        {/* WebKit needs explicit tab stops after the dialog takes focus. */}
        <button className="arcade-button" tabIndex={0} onClick={actions.close}>
          Keep tour
        </button>
        <button
          className="table-link"
          tabIndex={0}
          disabled={!view.ready || changed || !state.open}
          onKeyDown={avoidRepeatedSubmit}
          onClick={() => {
            actions.close();
            if (tour) controller.current?.startRun('tour', undefined, tour);
          }}
        >
          Start over
        </button>
      </div>
    </>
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

/** Renders whichever panel the dialog currently holds. */
function PanelBody(props: DialogProps) {
  const { view, state, actions, clipExport, controller } = props;
  const { panel } = state;
  if (panel === 'help') return <HelpPanel save={view.save} />;
  return (
    <div className="dialog-body" key={panel}>
      {panel === 'retire' && <RetireTour {...props} />}
      {panel === 'daily' && (
        <DailyPanel
          save={view.save}
          resume={() => {
            actions.close();
            void controller.current?.resumeRun('daily');
          }}
          start={() => {
            actions.close();
            controller.current?.startRun('daily');
          }}
        />
      )}
      {panel === 'replacement' && state.replacement && (
        <EquipmentChoice
          choice={state.replacement}
          onChoose={actions.takeUpgrade}
        />
      )}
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
    </div>
  );
}

// Help has no buttons inside the scrollable body. Start at the instructions
// so native Page Down and arrow keys work immediately, before tabbing to Close.
function helpFocus() {
  return document.querySelector<HTMLElement>('.panel-help .lesson');
}

function retireFocus() {
  return document.querySelector<HTMLButtonElement>(
    '.home-actions .new-tour, .campaign-picker button[aria-pressed="true"]',
  );
}

/** The one modal shell every panel is rendered inside. */
export function PanelDialog({
  view,
  state,
  actions,
  clipExport,
  controller,
}: DialogProps) {
  const { panel } = state;
  return (
    <Dialog
      open={state.open}
      onOpenChange={(next) => {
        if (!next) actions.close();
      }}
      onOpenChangeComplete={(next) => {
        if (!next && !state.open) actions.finishClose();
      }}
    >
      <DialogContent
        className={dialogClassName(panel)}
        initialFocus={panel === 'help' ? helpFocus : undefined}
        showCloseButton={panel !== 'retire'}
        finalFocus={
          panel === 'retire'
            ? retireFocus
            : panel === 'replacement'
              ? actions.replacementFocus
              : undefined
        }
      >
        <DialogHeading panel={panel} tab={state.settingsTab} save={view.save} />
        <PanelBody
          view={view}
          state={state}
          actions={actions}
          clipExport={clipExport}
          controller={controller}
        />
        {panel === 'replacement' && (
          <div className="equipment-footer">
            <button className="text-button" onClick={actions.close}>
              Cancel
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
