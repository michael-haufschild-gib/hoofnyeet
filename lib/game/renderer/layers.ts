import { Breakout } from './wreck/road-face';
import type { CrashSkin } from './wreck/crash-skin';
import type { GearShow } from '../effects/gear/stage';
import type { Deluge } from '../effects/deluge/stage';
import type { CoinJet } from '../effects/shaders/coin-jet';
import type { Riot } from '../effects/riot/stage';
import type { Monocle } from '../effects/opera/monocle';
import type { CarnageEffects } from '../effects/slapstick/carnage-effects';
import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  type Texture,
} from 'pixi.js';
import { type GameState, type Hat } from '../simulation';
import { type WorldId, type Ability } from '../content';
import type { ImpactEffects } from '../effects/impact-effects';
import { recordPerkEvent } from '../effects/motion/perk-motion';
import type { PerkEffects } from '../effects/perk-effects';
import type { RoutineShow } from '../effects/shows/routine-show';
import type { CombinationShow } from '../effects/shows/combination-show';
import type { StageScenery } from '../effects/scenery/stage';
import type { WeatherStage } from '../weather/stage';
import type { WorldAtmosphere } from '../effects/shaders/world-atmosphere';
import type { Gnashers } from '../art/gnashers';
import type { CameraFrame } from '../camera';
import { RenderBudget } from '../art/render-budget';
import { type PonyId, type PonyOutfit } from '../catalogue/cosmetics';
import type { Headwear } from '../art/headwear';

import { ArcadeCast } from '../crew/cast';
import { Projection } from '../effects/projection/show';
import { Grandstand } from './grandstand';
import { WorldSideshow } from './sideshow/stage';
import { ArenaArtwork } from './asset-loading';
import { TerrainPrints } from './terrain-prints';
import { TextureUploads } from './texture-uploads';

/** The booked acts and signature move select extra artwork before level setup. */
export type CourseKit = Pick<GameState, 'ability' | 'bill'> & {
  equipment?: readonly string[];
};

/** One piece of loose confetti: world-space velocity and remaining seconds. */
interface Particle {
  sprite: Sprite;
  vx: number;
  vy: number;
  life: number;
}

type Owned = { dispose(): void };

/**
 * One attempt to mount the scene. A failed attempt can drop its entire tree
 * while retaining the canvas, native context, preferences and decoded pictures.
 */
export class SceneLayers {
  scene = new Container();
  breakout = new Breakout();
  background = new Container();
  world = new Container();
  track = new Graphics();
  terrain = new Container();
  groundBase = new Graphics();
  decor = new Container();
  actors = new Container();
  fx = new Container();
  screenFx = new Graphics();
  gear: Record<string, Sprite> = {};
  aura = new Graphics();
  bgSprites: [Sprite] = [new Sprite()];
  sideshow = new WorldSideshow();
  pony = new Container();
  ponyParts: Record<string, Sprite> = {};
  shadow = new Graphics();
  playerMarker = new Graphics();
  playerLabel = new Text({
    text: 'STILL YOU',
    style: {
      fontFamily: 'Lilita One',
      fontSize: 12,
      fill: '#fff7d6',
      stroke: { color: '#254637', width: 4 },
    },
  });
  landingLabel = new Text({
    text: '',
    style: {
      fontFamily: 'Lilita One',
      fontSize: 15,
      fill: '#fff8e8',
      stroke: { color: '#853f2f', width: 4 },
    },
  });
  ringSprites: Graphics[] = [];
  crowdLayer = new Grandstand();
  spectators = this.crowdLayer.seats;
  courseProps: Sprite[] = [];
  textures: Record<string, Texture>;
  cast: ArcadeCast;
  private owners: Owned[] = [];
  readonly projection = this.own(new Projection());

  constructor(textures: Record<string, Texture> = {}) {
    this.textures = textures;
    this.cast = new ArcadeCast(textures);
  }

  /** Register each shader or texture owner before constructing the next one. */
  own<T extends Owned>(owner: T) {
    this.owners.push(owner);
    return owner;
  }

  /** Pixi destroys the children. Release the resources it cannot infer first. */
  protected releaseScene() {
    for (const owner of this.owners) owner.dispose();
    this.owners.length = 0;
  }
}

/** Shared drawing state. Layer code can read and pose the scene without
 * reaching back into the controller for frame or canvas lifecycle methods. */
export abstract class RenderStage extends SceneLayers {
  canvas: HTMLCanvasElement;
  app = new Application();
  ready = false;
  w = 1000;
  h = 600;
  reduced = false;
  gentle = false;
  hat: Hat = 'helmet';
  ponyId: PonyId = 'buttercup';
  best = 0;
  cameraX = 0;
  cameraY = 0;
  zoom = 1;
  captionInset = 0;
  hudInset = 0;
  framing: CameraFrame | null = null;
  terrainTiles: Sprite[] = [];
  terrainTextures = new TerrainPrints();
  hatLoading = new Map<Hat, Promise<void>>();
  preparedHats = new Set<Hat>();
  paletteTextures = new Map<string, Texture>();
  portraits = new Map<string, Record<string, string>>();
  outfit: PonyOutfit = { hat: 'helmet', ponyId: 'buttercup' };
  headwear!: Headwear;
  crashHeadwear!: Headwear;
  backgrounds = new Map<WorldId, Texture>();
  readonly backdropReaders = new Map<WorldId, number>();
  readonly dormantVenues = new Set<WorldId>();
  loading = new Map<WorldId, Promise<void>>();
  appCreated = false;
  readonly artwork = new ArenaArtwork();
  uploads = new TextureUploads();
  scenery?: StageScenery;
  weather?: WeatherStage;
  gnashers?: Gnashers;
  monocle?: Monocle;
  jet?: CoinJet;
  deluge?: Deluge;
  gearShow?: GearShow;
  riot?: Riot;
  impactEffects!: ImpactEffects;
  perkEffects!: PerkEffects;
  /** Capturing an effect's origin needs the animated rig. Load that data
   * with the arena so visiting the title never parses the pose library. */
  readonly captureEvent = recordPerkEvent;
  carnageEffects!: CarnageEffects;
  routineShow!: RoutineShow;
  combinationShow!: CombinationShow;
  atmosphere!: WorldAtmosphere;
  carnageLoading: Promise<void> | undefined;
  bodySprites = new Map<number, CrashSkin>();
  particles: Particle[] = [];
  labels: Text[] = [];
  initialized = false;
  disposed = false;
  lastWorld: WorldId = 'farm';
  lastTime: number | null = null;
  budget: RenderBudget;
  constructor(
    canvas: HTMLCanvasElement,
    resolution = Math.min(2, devicePixelRatio || 1),
  ) {
    super();
    this.canvas = canvas;
    this.budget = new RenderBudget(resolution);
  }

  abstract ponyTexture(part: string, id?: PonyId): Texture;
  abstract hatReady(hat: Hat): boolean;
  abstract loadAbility(
    ability: Ability,
    bill?: CourseKit['bill'],
  ): Promise<void>;
}
