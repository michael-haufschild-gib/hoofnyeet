import type { LoadBatch } from '../load-step';
import type { KeyPair } from './bindings';
import type { StampId } from '../catalogue/mastery';
import type { Playhead } from '../playback/player';
import type { Control, GameState, Hat } from '../simulation';
import type { PonyId } from '../catalogue/cosmetics';
import type { WorldId } from '../content';
import type { SaveData } from '../storage';
import type { RunState } from '../run';

/** A window and a headless rehearsal both consume views. Only the window
 * needs to fetch its controls before the first attempt can start. */
export interface GameHost {
  onView: (view: ViewState) => void;
  prepareField?: (code: LoadBatch) => Promise<void>;
  preload?: boolean;
}

/** Source of the actual gallop or jump gesture. Never recorded in a clip. */
export type PlayInput = 'keyboard' | 'mouse' | 'touch';

/** Captured input includes its control surface, browser pointer and action. */
export type PointerKey =
  `${'pad' | 'field'}-${number}-${'' | 'right-' | 'middle-'}${Control}`;

/** The interface surface currently on screen. */
export type Screen = 'home' | 'briefing' | 'game' | 'results' | 'pitstop';

/**
 * One published reading of the session for React.
 *
 * Every field is a copy, so holding a view state cannot mutate the live
 * session. `ready` folds in the picture's health: a lost WebGL context reads
 * as not ready even once loading has finished. `preparation` is non-null only
 * while a course is loading, and `fps` is a smoothed whole number.
 */
export interface ViewState {
  playInput?: PlayInput;
  keyPair?: KeyPair;
  game: GameState & { roadSpeed?: number };
  save: SaveData;
  run: RunState | null;
  screen: Screen;
  playback: ReturnType<Playhead['controls']> | null;
  ready: boolean;
  error: string;
  graphicsLost: boolean;
  preparation: {
    world: WorldId;
    progress: number;
    failed: boolean;
    guide?: 'reading' | 'queued';
  } | null;
  tutorial: boolean;
  newBest: boolean;
  newQuickBest?: boolean;
  newTourBest: boolean;
  newHats: Hat[];
  newGear: string[];
  newStamps: StampId[];
  archiveFailed: boolean;
  wardrobe: { hat: Hat; loading: boolean; error: string } | null;
  fps: number;
  /** Sound is switched on, but the browser plays nothing before a tap. */
  soundWaiting: boolean;
}

/**
 * A shareable incident: the retained frames, the events that dressed them and
 * the outfit they were performed in.
 *
 * `duration` is in seconds of recording clock, which includes hit freezes.
 * `contentVersion` lets a later build reject a recording it can no longer
 * reproduce.
 */
export interface Recording {
  contentVersion?: number;
  appearance?: { hat: Hat; ponyId?: PonyId; gentle: boolean; reduced: boolean };
  frames: GameState[];
  events: GameState['events'];
  duration: number;
}
