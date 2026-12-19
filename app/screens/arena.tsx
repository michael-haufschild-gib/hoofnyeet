import type { RefObject } from 'react';
import { GameCanvas } from './game-canvas';
import { PlanningScreens } from './planning';
import { CourseLoading, ErrorPanel } from './overlays';
import type { ControllerRef, ShellActions } from './types';
import type { Derived } from './derive-view';
import type { ViewState } from '@/lib/game/controller';

/** Controls, in-game overlays and results load together on course launch. */
export type Field = typeof import('../arcade/in-field/stage');

/** The class list the arena carries, which drives its per-screen layout. */
function arenaClassName(view: ViewState, derived: Derived) {
  const title = derived.home ? 'is-title' : 'is-playing';
  return `arena ${title} ${derived.air ? 'in-air' : ''} screen-${view.screen}`;
}

/** Loading and failures share a surface, without a second modal owner. */
function TransientOverlays({
  panelMounted,
  view,
  controller,
}: {
  panelMounted: boolean;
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
      {/* Retry takes focus on mount. A panel owns it through its exit. */}
      {!panelMounted && (view.error || view.graphicsLost) && (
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

/** The play field and every screen that is drawn over it. */
export function Arena({
  panelMounted,
  view,
  derived,
  controller,
  canvasRef,
  field,
  hudRef,
  captionRef,
  shopRef,
  challengeWarning,
  shopping,
  notice,
  actions,
}: {
  panelMounted: boolean;
  view: ViewState;
  derived: Derived;
  controller: ControllerRef;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  field: Field | null;
  hudRef: (node: HTMLDivElement | null) => void;
  captionRef: (node: HTMLDivElement | null) => void;
  shopRef: RefObject<HTMLDivElement | null>;
  challengeWarning: string;
  shopping: boolean;
  notice: string;
  actions: ShellActions;
}) {
  const preparing = view.preparation && !view.preparation.failed;
  return (
    <section
      className={arenaClassName(view, derived)}
      data-preparing={preparing ? '' : undefined}
      aria-label="Hoof and Yeet game"
    >
      <GameCanvas
        active={derived.playing}
        canvasRef={canvasRef}
        controller={controller}
        onFocus={actions.focus}
      />
      {field && (
        <field.ArenaTop
          active={derived.playing && !derived.replay}
          paused={derived.game.paused}
          controller={controller}
        />
      )}
      <PlanningScreens
        view={view}
        derived={derived}
        controller={controller}
        shopRef={shopRef}
        challengeWarning={challengeWarning}
        shopping={shopping}
        actions={actions}
      />
      {field && (
        <field.PlayScreens
          view={view}
          derived={derived}
          controller={controller}
          hudRef={hudRef}
          notice={notice}
          actions={actions}
        />
      )}
      <TransientOverlays
        panelMounted={panelMounted}
        view={view}
        controller={controller}
      />
      {field && (
        <field.Ticker
          captionRef={captionRef}
          game={derived.game}
          goal={derived.goal}
          showing={derived.playing && !derived.game.paused}
          run={derived.replay ? null : derived.run}
        />
      )}
    </section>
  );
}
