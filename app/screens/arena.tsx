import { CONTENT_VERSION } from '@/lib/game/content';
import type { RefObject } from 'react';
import { promptWord } from '../arcade/in-field/prompt';
import { FieldSignals } from '../arcade/in-field/signals';
import { ArenaTop, GameCanvas } from './game-canvas';
import { PlanningScreens } from './planning';
import { PlayHud } from './play-hud';
import { AttemptResults } from './attempt-results';
import { CourseLoading, ErrorPanel, Ticker } from './overlays';
import type { ControllerRef, ShellActions } from './types';
import type { Derived } from './derive-view';
import { HOME_TEAM } from '@/lib/game/catalogue/crew';
import type { ViewState } from '@/lib/game/controller';

/** The class list the arena carries, which drives its per-screen layout. */
function arenaClassName(view: ViewState, derived: Derived) {
  const title = derived.home ? 'is-title' : 'is-playing';
  return `arena ${title} ${derived.air ? 'in-air' : ''} screen-${view.screen}`;
}

/** Loading and failures share a surface, without a second modal owner. */
function TransientOverlays({
  view,
  controller,
}: {
  view: ViewState;
  controller: ControllerRef;
}) {
  return (
    <>
      {view.preparation && !view.preparation.failed && !view.graphicsLost && (
        <CourseLoading
          run={view.run}
          world={view.preparation.world}
          progress={view.preparation.progress}
          guide={!!view.preparation.guide}
          onBack={() => controller.current?.home()}
        />
      )}
      {(view.error || view.graphicsLost) && (
        <ErrorPanel
          onBack={
            view.preparation ? () => controller.current?.home() : undefined
          }
          error={view.error}
          graphicsLost={view.graphicsLost}
          onRetry={() => {
            if (view.preparation && !view.graphicsLost) {
              void controller.current?.launch(view.preparation.world);
              return;
            }
            window.location.reload();
          }}
        />
      )}
    </>
  );
}

function speak(controller: ControllerRef, world: Derived['game']['world']) {
  const audio = controller.current?.audio;
  if (!audio?.effects) return;
  void audio.unlock().then(() =>
    audio.event({
      kind: 'crew',
      x: 0,
      y: 0,
      sound: 'go-' + HOME_TEAM[world],
    }),
  );
}

function liveCues(
  view: ViewState,
  derived: Derived,
  controller: ControllerRef,
) {
  if (
    !derived.playing ||
    derived.replay ||
    view.preparation ||
    view.graphicsLost ||
    view.error
  )
    return null;
  return (
    <FieldSignals
      game={derived.game}
      save={view.save}
      controller={controller}
      source={view.playInput}
      pair={view.keyPair}
    />
  );
}

function judgeControls({ save, playInput, keyPair }: ViewState) {
  if (!playInput || playInput === 'touch') return;
  return {
    primary: promptWord('primary', save, playInput, { pair: keyPair }),
    secondary: promptWord('secondary', save, playInput, { pair: keyPair }),
  };
}

/** The screens drawn over a live or just-finished attempt. */
function PlayScreens({
  view,
  derived,
  controller,
  hudRef,
  notice,
  actions,
}: {
  view: ViewState;
  derived: Derived;
  controller: ControllerRef;
  hudRef: (node: HTMLDivElement | null) => void;
  notice: string;
  actions: ShellActions;
}) {
  const { game, run, goal, route } = derived;
  const bestQuick =
    run?.contentVersion === CONTENT_VERSION ? view.save.bestQuick : undefined;
  return (
    <>
      {derived.playing && (
        <PlayHud
          game={game}
          run={run}
          goal={goal}
          replay={derived.replay}
          hudRef={hudRef}
        />
      )}
      {liveCues(view, derived, controller)}
      {derived.results && run && (
        <AttemptResults
          controls={judgeControls(view)}
          gentle={view.save.gentle}
          pony={view.save.pony}
          game={game}
          run={run}
          route={route}
          goal={goal}
          newBest={view.newBest}
          newQuickBest={view.newQuickBest}
          bestQuick={bestQuick}
          newTourBest={view.newTourBest}
          newHats={view.newHats}
          newGear={view.newGear}
          newStamps={view.newStamps}
          onStamps={() => actions.open('stamps')}
          notice={
            notice ||
            (view.archiveFailed
              ? 'Clip not saved. Share it now to keep it.'
              : '')
          }
          onWardrobe={actions.openWardrobe}
          onMic={() => speak(controller, game.world)}
          onKeep={actions.continueTour}
          onNext={() => {
            actions.setShopping(false);
            controller.current?.pitstop();
          }}
          onRetry={actions.launch}
          onSurprise={actions.surprise}
          onAgain={() => {
            void controller.current?.again();
          }}
          onReplay={() => controller.current?.replayIncident()}
          onShare={() => actions.open('clip')}
        />
      )}
      <TransientOverlays view={view} controller={controller} />
    </>
  );
}

/** The play field and every screen that is drawn over it. */
export function Arena({
  view,
  derived,
  controller,
  canvasRef,
  hudRef,
  shopRef,
  challengeWarning,
  shopping,
  notice,
  actions,
}: {
  view: ViewState;
  derived: Derived;
  controller: ControllerRef;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  hudRef: (node: HTMLDivElement | null) => void;
  shopRef: RefObject<HTMLDivElement | null>;
  challengeWarning: string;
  shopping: boolean;
  notice: string;
  actions: ShellActions;
}) {
  const game = derived.game;
  return (
    <section
      className={arenaClassName(view, derived)}
      data-preparing={
        view.preparation && !view.preparation.failed ? '' : undefined
      }
      aria-label="Hoof and Yeet game"
    >
      <GameCanvas
        active={derived.playing}
        canvasRef={canvasRef}
        controller={controller}
        onFocus={actions.focus}
      />
      <ArenaTop derived={derived} onPause={() => controller.current?.pause()} />
      <PlanningScreens
        view={view}
        derived={derived}
        controller={controller}
        shopRef={shopRef}
        challengeWarning={challengeWarning}
        shopping={shopping}
        actions={actions}
      />
      <PlayScreens
        view={view}
        derived={derived}
        controller={controller}
        hudRef={hudRef}
        notice={notice}
        actions={actions}
      />
      <Ticker
        game={game}
        goal={derived.goal}
        showing={derived.playing && !game.paused}
        run={derived.replay ? null : derived.run}
      />
    </section>
  );
}
