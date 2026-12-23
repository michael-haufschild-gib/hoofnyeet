import { lazy, Suspense, useState } from 'react';
import { Dialog, DialogContent, DialogDescription } from './game-modal';
import { CAMPAIGNS, campaignOf } from '@/lib/game/campaign';
import { savedRun } from '@/lib/game/session/checkpoints';
import { DailyPanel } from './daily-panel';
import { HelpPanel } from './help-panel';
import { DialogHeading, dialogClassName } from './dialog-heading';
import { EquipmentChoice } from '../equipment-choice';
import { avoidRepeatedSubmit } from '../screens/shell-actions';
import type { DialogProps } from './panel-contents';

const PanelContents = lazy(() =>
  import('./panel-contents').catch(() => ({ default: MenuUnavailable })),
);

function MenuUnavailable() {
  return (
    <p role="alert">
      This menu didn’t load. Check your connection and reload to try again.
    </p>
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

/** Renders whichever panel the dialog currently holds. */
function PanelBody(props: DialogProps) {
  const { view, state, actions, controller } = props;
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
      {panel &&
        panel !== 'daily' &&
        panel !== 'retire' &&
        panel !== 'replacement' && (
          <Suspense fallback={<output>Opening menu…</output>}>
            <PanelContents {...props} />
          </Suspense>
        )}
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
        className={dialogClassName(panel, view.save.reduced)}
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
