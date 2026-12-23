import { WaitingProps } from './wreck/waiting-props';
import { Clinic } from './wreck/clinic';
import { Anatomy } from './anatomy/wardrobe';
import { extraCostumes } from './visitors';
import { SpecialShow } from '../special/show';
import { Halo } from '../art/spine/halo';
import { Breakout } from './wreck/road-face';
import type { CrashSkin } from './wreck/crash-skin';
import type { GearShow } from '../effects/gear/stage';
import type { Deluge } from '../effects/deluge/stage';
import type { CoinJet } from '../effects/shaders/coin-jet';
import type { Riot } from '../effects/riot/stage';
import type { Mayhem } from '../mayhem/stage';
import type { Monocle } from '../effects/opera/monocle';
import type { CarnageEffects } from '../effects/slapstick/carnage-effects';
import {
  WebGLRenderer,
  WebGPURenderer,
  type Renderer,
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
import { CourseTrack } from '../art/flight';
import type { Gnashers } from '../art/jaws/gnashers';
import type { CameraFrame } from '../camera';
import { RenderBudget } from '../art/render-budget';
import { type PonyId, type PonyOutfit } from '../catalogue/cosmetics';
import type { LongNeck } from '../art/spine/neck';
import type { Surrender } from '../art/spine/surrender';
import type { Coat } from '../art/spine/coat';
import type { Eyelids } from '../art/spine/eyelids';
import type { FlexFace } from '../art/spine/face';
import type { Headwear } from '../art/headwear';

import { ArcadeCast } from '../crew/cast';
import { Projection } from '../effects/projection/show';
import { Grandstand } from './grandstand';
import { Roadshow } from '../art/rivals/ambush';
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
  track = new CourseTrack();
  terrain = new Container();
  groundBase = new Graphics();
  decor = new Container();
  actors = new Container();
  fx = new Container();
  gear: Record<string, Sprite> = {};
  aura = new Halo();
  bgSprites: [Sprite] = [new Sprite()];
  sideshow = new WorldSideshow();
  pony = new Container();
  longNeck: LongNeck | undefined = undefined;
  surrender: Surrender | undefined = undefined;
  coat: Coat | undefined = undefined;
  flexFace: FlexFace | undefined = undefined;
  eyelids: Eyelids | undefined = undefined;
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
  waitingProps = new WaitingProps();
  roadshow = new Roadshow();
  special = new SpecialShow();
  textures: Record<string, Texture>;
  cast: ArcadeCast;
  private owners: Owned[] = [];
  readonly projection = this.own(new Projection());
  readonly clinic = this.own(new Clinic());
  readonly anatomy = this.own(new Anatomy());

  constructor(textures: Record<string, Texture> = {}) {
    this.textures = textures;
    this.cast = new ArcadeCast(textures);
    // The track crosses Pixi's automatic batching threshold as the coils enter
    // the frame. Exercise that pipeline on the ground below the opening pose.
    this.groundBase.context.batchMode = 'no-batch';
    this.groundBase.rect(0, 0, 1, 1).fill(0xffffff);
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

interface Surface {
  canvas: HTMLCanvasElement;
  uploads: TextureUploads;
  resolution: number;
}

// Pixi's generic WebGPU probe creates and abandons a whole device.
// Use the same adapter and device for the test and the actual picture.
async function fallbackDevice() {
  try {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter();
    if (!adapter) throw new Error('No graphics adapter available.');
    return { adapter, device: await adapter.requestDevice() };
  } catch (cause) {
    throw new Error(
      'No WebGL picture. Enable graphics acceleration or close other tabs, then retry.',
      { cause },
    );
  }
}

// The session owns its frame clock, canvas size and pointer listeners.
// Give Pixi the reserved context directly. Its generic auto-detection also
// falls back to Canvas2D, which cannot run the arena's meshes or uploads.
class Display {
  readonly stage = new Container();
  renderer!: Renderer;

  async init({ canvas, uploads, resolution }: Surface) {
    // A high-density back buffer already downsamples at presentation.
    // The one-off vector terrain prints keep their own antialiasing.
    const antialias = resolution < 1.5;
    const webgl = uploads.reserve(canvas, antialias);
    const options = {
      canvas,
      // Size to the measured viewport before the first draw. A 1000×600
      // placeholder costs 2.4 million pixels on a DPR2 phone.
      width: 1,
      height: 1,
      resolution,
      skipExtensionImports: true,
      autoDensity: false,
      antialias,
      background: '#9ce4dc',
    };
    if (webgl) {
      const renderer = new WebGLRenderer();
      await renderer.init({ ...options, ...webgl });
      this.renderer = renderer;
    } else {
      const gpu = await fallbackDevice();
      try {
        const renderer = new WebGPURenderer();
        await renderer.init({ ...options, gpu });
        this.renderer = renderer;
      } catch (error) {
        gpu.device.destroy();
        throw error;
      }
    }
  }

  get screen() {
    return this.renderer.screen;
  }

  render() {
    this.renderer.render({ container: this.stage });
  }

  destroy() {
    const device = 'gpu' in this.renderer && this.renderer.gpu.device;
    try {
      this.stage.destroy({ children: true });
      this.renderer.destroy(false);
    } finally {
      if (device) device.destroy();
    }
  }
}

/** Shared drawing state. Layer code can read and pose the scene without
 * reaching back into the controller for frame or canvas lifecycle methods. */
export abstract class RenderStage extends SceneLayers {
  canvas: HTMLCanvasElement;
  readonly app = new Display();
  ready = false;
  w = 1000;
  h = 600;
  reduced = false;
  private soft = false;
  get gentle() {
    return this.soft;
  }
  set gentle(value: boolean) {
    if (this.soft === value) return;
    this.soft = value;
    if (!value && this.ready) {
      void this.clinic.resume(this);
      this.anatomy.resume(this);
      if (!this.reduced) void this.deluge?.balcony.stock.prepare(this);
    }
    // A pause toggle is the only switch without a subsequent prepareLevel.
    if (value && this.ready && this.backgrounds.has(this.lastWorld)) {
      void Promise.allSettled(extraCostumes(this, this.lastWorld));
    }
  }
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
  mayhem?: Mayhem;
  impactEffects!: ImpactEffects;
  perkEffects!: PerkEffects;
  /** Capturing an effect's origin needs the animated rig. Load that data
   * with the arena so visiting the title never parses the pose library. */
  readonly captureEvent = recordPerkEvent;
  carnageEffects!: CarnageEffects;
  routineShow!: RoutineShow;
  combinationShow!: CombinationShow;
  atmosphere!: WorldAtmosphere;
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
