import { useCallback, type RefObject } from 'react';
import type { Friend } from '../arcade/sticker';
import { TitleScreen } from './title-screen';
import { Briefing } from './briefing';
import { PitStop } from './pit-stop';
import type { ControllerRef, ShellActions } from './types';
import type { Derived } from './derive-view';
import { savedRun } from '@/lib/game/session/checkpoints';
import type { ViewState } from '@/lib/game/controller';

function callFriend(controller: ControllerRef, friend: Friend) {
  const audio = controller.current?.audio;
  if (!audio || (!audio.music && !audio.effects)) return;
  void audio.unlock().then(() => audio.titleBoop(friend));
}

function HomeScreen({
  view,
  controller,
  challengeWarning,
  dailyBest,
  actions,
}: {
  view: ViewState;
  controller: ControllerRef;
  challengeWarning: string;
  dailyBest: Derived['dailyBest'];
  actions: ShellActions;
}) {
  const call = useCallback(
    (friend: Friend) => callFriend(controller, friend),
    [controller],
  );
  return (
    <TitleScreen
      save={view.save}
      ready={view.ready}
      challengeWarning={challengeWarning}
      dailyBest={dailyBest}
      onPlayTour={() => {
        if (savedRun(view.save, 'tour')) {
          void controller.current?.resumeRun();
          return;
        }
        actions.start('tour');
      }}
      onNewTour={() => actions.start('tour')}
      onQuickPlay={actions.surprise}
      onFreePlay={() => actions.open('free')}
      onCall={call}
      onDaily={() => {
        if (savedRun(view.save, 'daily')) actions.open('daily');
        else actions.start('daily');
      }}
      onLevels={() => actions.open('levels')}
      onWardrobe={actions.openWardrobe}
      onUpgrades={() => actions.open('upgrades')}
    />
  );
}

/** The screens the player navigates between: title, briefing and pit stop. */
export function PlanningScreens({
  view,
  derived,
  controller,
  shopRef,
  challengeWarning,
  shopping,
  actions,
}: {
  view: ViewState;
  derived: Derived;
  controller: ControllerRef;
  shopRef: RefObject<HTMLDivElement | null>;
  challengeWarning: string;
  shopping: boolean;
  actions: ShellActions;
}) {
  const { run, goal, route } = derived;
  if (view.preparation) return null;
  return (
    <>
      {derived.home && (
        <HomeScreen
          view={view}
          controller={controller}
          challengeWarning={challengeWarning}
          dailyBest={derived.dailyBest}
          actions={actions}
        />
      )}
      {view.screen === 'briefing' && run && (
        <Briefing
          run={run}
          route={route}
          goal={goal}
          worlds={derived.worlds}
          ready={view.ready}
          tourBest={derived.tourBest}
          onSwitchPair={(mask) => controller.current?.switchPair(mask)}
          onSelectCampaign={(campaign) =>
            controller.current?.selectCampaign(campaign)
          }
          onPlayWorld={(world) => {
            void controller.current?.launch(world);
          }}
        />
      )}
      {view.screen === 'pitstop' && run && (
        <PitStop
          run={run}
          route={route}
          build={derived.build}
          ready={view.ready}
          shopping={shopping}
          shopRef={shopRef}
          onChooseOffer={actions.chooseOffer}
          onToggleShopping={() => actions.setShopping(!shopping)}
          onInsurance={() => controller.current?.insurance()}
          onReroll={() => controller.current?.reroll()}
          onContinue={actions.continueTour}
        />
      )}
    </>
  );
}
