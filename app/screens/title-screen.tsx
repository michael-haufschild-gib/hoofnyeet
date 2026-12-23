import { memo } from 'react';
import { LoadedDie } from '../quick/die';
import { SlidersHorizontal } from 'lucide-react';
import { SkyCircus, TitleLogo } from '../arcade/sky-circus';
import { Sticker, type Friend } from '../arcade/sticker';
import { WinterShow, WinterSky } from '../festive/title';
import { campaignStep } from '@/lib/game/campaign';
import { savedRun } from '@/lib/game/session/checkpoints';
import type { SaveData } from '@/lib/game/storage';

interface TitleProps {
  save: SaveData;
  ready: boolean;
  challengeWarning: string;
  dailyBest: number | undefined;
  onPlayTour: () => void;
  onNewTour: () => void;
  onQuickPlay: () => void;
  onFreePlay: () => void;
  onCall: (friend: Friend) => void;
  onDaily: () => void;
  onLevels: () => void;
  onWardrobe: () => void;
  onUpgrades: () => void;
}

const Poster = memo(function Poster({ onCall }: Pick<TitleProps, 'onCall'>) {
  return (
    <>
      <TitleLogo />
      <SkyCircus onCall={onCall} />
    </>
  );
});

function PlayButtons(props: TitleProps) {
  const { ready } = props;
  const tour = savedRun(props.save, 'tour');
  return (
    <div className="home-actions">
      <div className="quick-choices">
        <button
          className="press quick-play"
          aria-label="Quick play"
          title="Random scene and extras"
          disabled={!ready}
          onClick={props.onQuickPlay}
        >
          <LoadedDie />
          <span>
            Quick play<small>Random setup</small>
          </span>
        </button>
        <button
          className="press free-play"
          aria-label="Free play"
          title="Pick a scene and extras"
          onClick={props.onFreePlay}
          disabled={!ready}
        >
          <SlidersHorizontal strokeWidth={3} aria-hidden="true" />
          <span>
            Free play<small>Choose setup</small>
          </span>
        </button>
      </div>
      <button
        className="press start-button"
        disabled={!ready}
        onClick={props.onPlayTour}
      >
        <Sticker name="flags" />
        <span>
          {tour ? 'RESUME TOUR' : 'PLAY TOUR'}
          {!tour && <small aria-hidden="true">Who’s in the boot?</small>}
          {tour && (
            <small>
              Event {tour.stage + 1} / {campaignStep(tour).events}
              {tour.status === 'pitstop' && ' cleared'}
            </small>
          )}
        </span>
      </button>
      {tour && (
        <button
          className="new-tour"
          onClick={props.onNewTour}
          disabled={!ready}
        >
          New tour
        </button>
      )}
    </div>
  );
}

function Destinations(props: TitleProps) {
  return (
    <nav className="home-destinations" aria-label="Explore the game">
      <button
        onClick={props.onDaily}
        disabled={!props.ready}
        title={
          props.dailyBest
            ? `Daily best: ${props.dailyBest.toLocaleString()}`
            : 'Today’s shared course'
        }
      >
        <Sticker name="calendar" />
        <span>Daily</span>
      </button>
      <button onClick={props.onLevels}>
        <Sticker name="map" />
        <span>Levels</span>
      </button>
      <button disabled={!props.ready} onClick={props.onWardrobe}>
        <Sticker name="hat" />
        <span>Pony &amp; hats</span>
      </button>
      <button onClick={props.onUpgrades}>
        <Sticker name="rocket" />
        <span>Upgrades</span>
      </button>
    </nav>
  );
}

/** The title uses a landscape composition and stacks the same controls on phones. */
export function TitleScreen(props: TitleProps) {
  return (
    <div className="tour-home">
      <WinterSky />
      <div className="cover-art">
        <Poster onCall={props.onCall} />
        <PlayButtons {...props} />
        <Destinations {...props} />
      </div>
      <WinterShow />
      {props.challengeWarning && (
        <output className="challenge-warning">{props.challengeWarning}</output>
      )}
    </div>
  );
}
