import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { holdRun } from '@/lib/game/session/gallop';
import { toggleSound } from '@/lib/game/session/session-preferences';
import { Topbar } from './screens/topbar';
import { Arena, type Field } from './screens/arena';
import { useResultTaps } from './arcade/in-field/result-taps';
import { CONTENT_VERSION } from '@/lib/game/content';
import { LiveAnnouncer, TutorialDialog } from './screens/shell-chrome';
import { PanelDialog } from './panels/panel-dialog';
import { deriveView, type Derived } from './screens/derive-view';
import { playTarget, shellActions } from './screens/shell-actions';
import { useClipExport } from './screens/use-clip-export';
import { usePanelState, type PanelStateStore } from './screens/use-panel-state';
import { usePonyPortraits } from './screens/use-pony-portraits';
import type { ControllerRef } from './screens/types';
import { GameController, type ViewState } from '@/lib/game/controller';
import { createGame } from '@/lib/game/simulation';
import { defaultSave } from '@/lib/game/storage';
import { registerGameTools } from '@/lib/game/webmcp';
import { loadStep } from '@/lib/game/load-step';
import { parseChallenge } from '@/lib/game/run';

const initial: ViewState = {
  game: createGame(),
  save: defaultSave(),
  run: null,
  playback: null,
  screen: 'home',
  ready: false,
  error: '',
  graphicsLost: false,
  preparation: null,
  tutorial: false,
  newBest: false,
  newTourBest: false,
  newHats: [],
  newGear: [],
  newStamps: [],
  archiveFailed: false,
  wardrobe: null,
  fps: 60,
};

/** Warns when the address carries a challenge this build can no longer run. */
function challengeWarningFor() {
  const search = window.location.search;
  if (!new URLSearchParams(search).has('seed')) return '';
  if (parseChallenge(search)) return '';
  return 'That challenge uses an older or unsupported course. Start a fresh run below.';
}

/** The class list on the page root, which drives the per-screen layout. */
function pageClassName(view: ViewState, home: boolean, playing: boolean) {
  const reduced = view.save.reduced ? 'reduced-motion' : '';
  const state = `${home ? 'is-home' : ''} ${playing ? 'is-active' : ''}`;
  return `game-page unstable play-first ${state} ${reduced}`;
}

/**
 * Constructs the controller against the mounted canvas and returns the
 * teardown that disposes it, unregisters its tools, and cancels any export
 * still encoding. Called from an effect, never during render.
 */
function attachController(
  canvas: HTMLCanvasElement,
  controller: ControllerRef,
  exportAbort: { current: AbortController | null },
  setView: (view: ViewState) => void,
  setField: (field: Field) => void,
) {
  const preload =
    import.meta.env.DEV && Reflect.get(window, '__hoofPreload') === true;
  const session = new GameController(canvas, {
    onView: setView,
    preload,
    async prepareField(code) {
      const field = await loadStep(
        'Course controls',
        () => import('./arcade/in-field/stage'),
        undefined,
        code,
      );
      if (!session.disposed) setField(field);
    },
  });
  controller.current = session;
  const unregister = registerGameTools(session);
  if (import.meta.env.DEV) {
    Reflect.set(window, '__hoof', session);
  }
  return () => {
    exportAbort.current?.abort();
    unregister();
    session.dispose();
    controller.current = null;
    Reflect.deleteProperty(window, '__hoof');
  };
}

/** Esc dismisses exactly one modal. While a panel is open or animating
 * out, the pause card must not intercept its keystrokes underneath. */
function showPause(view: ViewState) {
  return (
    view.screen === 'game' &&
    view.game.paused &&
    !view.playback &&
    !view.tutorial &&
    !view.graphicsLost &&
    !view.error
  );
}

function showGuide(view: ViewState) {
  return (
    !view.graphicsLost &&
    !view.error &&
    (view.tutorial || !!view.preparation?.guide)
  );
}

interface DialogProps {
  field: Field | null;
  view: ViewState;
  derived: Derived;
  panels: PanelStateStore;
  portraits: ReturnType<typeof usePonyPortraits>;
  clipExport: ReturnType<typeof useClipExport>;
  controller: ControllerRef;
  actions: ReturnType<typeof shellActions>;
}

/** A panel stays mounted while it closes. Only skip updates between two
 * live frames with neither a panel, a guide nor a pause card. */
function quietField({ view, panels }: DialogProps) {
  return (
    view.screen === 'game' &&
    !view.game.paused &&
    !view.preparation &&
    !view.tutorial &&
    !panels.panel
  );
}

const Dialogs = memo(
  DialogLayer,
  (previous, next) => quietField(previous) && quietField(next),
);

function DialogLayer({
  field,
  view,
  derived,
  panels,
  portraits,
  clipExport,
  controller,
  actions,
}: DialogProps) {
  return (
    <>
      {field && !panels.panel && showPause(view) && (
        <field.PauseScreen
          view={view}
          derived={derived}
          onResume={() => {
            controller.current?.pause(false);
            actions.focus();
          }}
          onSettings={() => actions.open('settings')}
          onHome={() => controller.current?.home()}
        />
      )}
      {/* A panel stays mounted through its Base UI exit animation. */}
      {panels.panel && (
        <PanelDialog
          view={view}
          state={{
            panel: panels.panel,
            open: panels.open,
            replacement: panels.replacement,
            archive: panels.archive,
            settingsTab: panels.tab,
            remap: panels.remap,
            portraits: portraits.portraits,
            portraitError: portraits.error,
          }}
          actions={{ ...actions, retryPortraits: portraits.retry }}
          clipExport={clipExport}
          controller={controller}
        />
      )}
      {showGuide(view) && (
        <TutorialDialog
          preparation={view.preparation}
          contentVersion={view.run?.contentVersion ?? CONTENT_VERSION}
          kit={view.run ?? undefined}
          keyboard={{
            pair: view.keyPair,
            choose: (pair) => controller.current?.practiceKeys(pair),
          }}
          onBack={() => controller.current?.home()}
          save={view.save}
          assisted={holdRun(view.run)}
          onDismiss={() => {
            controller.current?.dismissTutorial();
            if (!view.preparation) actions.focus();
          }}
        />
      )}
    </>
  );
}

// Follow a keyboard player from the field to the next action. Leave
// a chosen control, a dialog or a touch player's scorecard alone.
function usePlayFocus(
  { screen, ready, playInput }: ViewState,
  { panel }: PanelStateStore,
  canvas: RefObject<HTMLCanvasElement | null>,
) {
  useEffect(() => {
    if (!ready || panel) return;
    const results = screen === 'results';
    if (results && playInput !== 'keyboard') return;
    const active = document.activeElement;
    if (active !== document.body && !(results && active === canvas.current))
      return;
    playTarget(screen, canvas.current)?.focus({ preventScroll: true });
  }, [screen, ready, playInput, panel, canvas]);
}

function useSession() {
  const canvas = useRef<HTMLCanvasElement>(null),
    controller = useRef<GameController | null>(null),
    exportAbort = useRef<AbortController | null>(null);
  const [field, setField] = useState<Field | null>(null);
  const [view, setView] = useState(initial);
  const clipExport = useClipExport(controller, exportAbort);
  useEffect(() => {
    if (!canvas.current) return;
    return attachController(
      canvas.current,
      controller,
      exportAbort,
      setView,
      setField,
    );
  }, []);
  const hudRef = useCallback((node: HTMLDivElement | null) => {
    controller.current?.observeHud(node);
  }, []);

  const captionRef = useCallback((node: HTMLDivElement | null) => {
    controller.current?.observeHud(node, 'caption');
  }, []);

  return { canvas, controller, field, view, hudRef, captionRef, clipExport };
}

/** The session publishes gameplay and this page owns navigation and dialogs. */
export default function Home() {
  const [challengeWarning] = useState(challengeWarningFor);
  const { canvas, controller, field, view, hudRef, captionRef, clipExport } =
    useSession();
  const shop = useRef<HTMLDivElement | null>(null),
    replacementTrigger = useRef<HTMLButtonElement | null>(null);
  const [shopping, setShopping] = useState(false);
  const panels = usePanelState();
  const dressing = panels.panel === 'settings' && panels.tab === 'wardrobe';
  const portraits = usePonyPortraits(controller, view, dressing);

  useEffect(() => {
    if (shopping) shop.current?.scrollIntoView({ block: 'nearest' });
  }, [shopping]);
  usePlayFocus(view, panels, canvas);

  const derived = deriveView(view);
  const resultTaps = useResultTaps(derived);
  const actions = shellActions(() => ({
    controller,
    canvas,
    replacementTrigger,
    panels,
    shopping,
    setShopping,
    playing: derived.playing,
    run: derived.run,
    clipExport,
  }));

  return (
    <main
      className={pageClassName(view, derived.home, derived.playing)}
      data-panel={panels.panel ?? undefined}
      {...resultTaps}
    >
      {!derived.playing && (
        <Topbar
          home={derived.home}
          best={view.save.best}
          onHelp={() => actions.open('help')}
          onRecord={() => actions.open('scrapbook')}
          soundOn={!!(view.save.music || view.save.effects)}
          onHome={() => controller.current?.home()}
          onToggleSound={() => {
            if (controller.current) toggleSound(controller.current);
          }}
          onSettings={() => actions.open('settings')}
        />
      )}
      <Arena
        panelMounted={!!panels.panel}
        field={field}
        view={view}
        derived={derived}
        controller={controller}
        canvasRef={canvas}
        hudRef={hudRef}
        captionRef={captionRef}
        shopRef={shop}
        challengeWarning={challengeWarning}
        shopping={shopping}
        notice={clipExport.notice}
        actions={actions}
      />
      {field && (
        <field.FieldControls
          view={view}
          derived={derived}
          controller={controller}
        />
      )}
      <Dialogs
        field={field}
        view={view}
        derived={derived}
        panels={panels}
        portraits={portraits}
        clipExport={clipExport}
        controller={controller}
        actions={actions}
      />
      <LiveAnnouncer derived={derived} />
    </main>
  );
}
