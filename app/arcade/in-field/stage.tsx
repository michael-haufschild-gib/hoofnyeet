import { memo } from 'react';
import { usePauseButton } from '../pause';
import { Pause, Play } from 'lucide-react';
import { bounceCue, runwayGoal } from '../skill-progress';
import { feud, LocalCast } from '../../tour/feud';
import type { GameState } from '@/lib/game/simulation';
import type { RunState } from '@/lib/game/run';
import { CONTENT_VERSION } from '@/lib/game/content';
import { promptWord } from './prompt';
import { FieldSignals } from './signals';
import { PlayHud } from '../../screens/play-hud';
import { AttemptResults } from '../../screens/attempt-results';
import { HOME_TEAM } from '@/lib/game/catalogue/crew';
export { PauseScreen } from '../pause';
import { ReplayDeck } from '../replay-deck';
import { ActionPads } from '../../screens/action-pads';
import type { ControllerRef, ShellActions } from '../../screens/types';
import type { Derived } from '../../screens/derive-view';
import type { ViewState } from '@/lib/game/controller';
import { holdRun } from '@/lib/game/session/gallop';
import '../field.css';
import '../../quick/reveal.css';
import '../hud.css';
import '../pads.css';
import './signals.css';
import './bank.css';
import './special.css';
import '../replay.css';
import '../../scoreboard/results.css';
import '../../scoreboard/boot-clue.css';
import '../../scoreboard/interview.css';
import '../../scoreboard/verdict.css';
import '../../scoreboard/short-results.css';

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
      goal={derived.goal}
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
export function PlayScreens({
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
    </>
  );
}

/** Keep play and replay on the same input surface underneath the arena. */
export function FieldControls({
  view,
  derived,
  controller,
}: {
  view: ViewState;
  derived: Derived;
  controller: ControllerRef;
}) {
  if (view.playback)
    return (
      <ReplayDeck
        controller={controller}
        reading={view.playback}
        paused={view.game.paused}
      />
    );
  if (!derived.playing) return null;
  return (
    <ActionPads
      game={derived.game}
      goal={derived.goal}
      save={view.save}
      pair={view.keyPair}
      assisted={holdRun(view.run)}
      controller={controller}
    />
  );
}

/** The pause control changes only when play stops, resumes or leaves the field. */
export const ArenaTop = memo(function ArenaTop({
  active,
  paused,
  controller,
}: {
  active: boolean;
  paused: boolean;
  controller: ControllerRef;
}) {
  const press = usePauseButton(
    () => !paused,
    () => {
      if (!controller.current?.state.paused) controller.current?.pause(true);
    },
    () => controller.current?.pause(),
  );
  const { Icon, label } = paused
    ? { Icon: Play, label: 'Resume game' }
    : { Icon: Pause, label: 'Pause game' };
  return (
    <div className="arena-top">
      {active && (
        <button
          className="arena-pause"
          data-field-control=""
          tabIndex={0}
          {...press}
          aria-label={label}
        >
          <Icon size={18} />
        </button>
      )}
    </div>
  );
});

function crashLine(game: GameState, goal: Derived['goal']) {
  if (game.phase !== 'landing') return;
  if (game.failed) return game.failureReason;
  return (goal && bounceCue(game, goal)) ?? game.wreck?.caption;
}

function atTheStart(game: GameState) {
  return (
    game.phase === 'countdown' ||
    game.phase === 'runup' ||
    game.phase === 'approach' ||
    game.phase === 'compression'
  );
}

/** The same strip tees up the local joke on the track, leaves the
 * whole screen to the rider in flight and delivers it on impact. */
export function Ticker({
  captionRef,
  game,
  showing,
  run,
  goal,
}: {
  captionRef: (node: HTMLDivElement | null) => void;
  game: GameState;
  showing: boolean;
  goal: Derived['goal'];
  run: RunState | null;
}) {
  const story = showing && atTheStart(game) ? feud(run, game.world) : undefined;
  const mission = run && run.contentVersion >= 10 ? goal : null;
  const caption = showing
    ? (story?.line ?? crashLine(game, mission))
    : undefined;
  return (
    <div
      ref={captionRef}
      className={`ticker ${caption ? 'has-commentary' : ''}`}
      data-start={story ? '' : undefined}
    >
      {story && <LocalCast world={game.world} rival={story.rival} />}
      <div className="play-caption" aria-live="polite" aria-atomic="true">
        {caption}
      </div>
      {story && goal && (
        <span className="runway-goal">{runwayGoal(game, goal)}</span>
      )}
    </div>
  );
}
