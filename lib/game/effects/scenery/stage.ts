import { PAPER_VERTEX, PAPER_FRAGMENT } from './paper';
import {
  Mesh,
  type MeshGeometry,
  PlaneGeometry,
  type Shader,
  Container,
  type Renderer,
  Sprite,
  Texture,
} from 'pixi.js';
import { GROUND_Y } from '../../art/geometry';
import { SHOULDER } from '../../art/running-lane';
import type { StormShot } from '../../weather/framing';
import type { GameState } from '../../game-state';
import {
  proceduralProgram,
  SceneShader,
  selectProgram,
} from '../shaders/procedural-program';
import { unitMeshQuad } from '../shaders/scene-mesh';
import { lightAt } from './mood';
import { SceneryMotion, type SceneryCamera } from './motion';

interface Stage extends SceneryCamera {
  background: Container;
  sideshow: Container;
  bgSprites: readonly [Sprite];
  reduced: boolean;
  budget: { density: number };
}

const ROWS = 36;

function foldingGrid() {
  const grid = new PlaneGeometry({
    width: 1,
    height: 1,
    verticesX: 49,
    verticesY: ROWS + 1,
  });
  const shorts = new Uint16Array(grid.indices);
  // WebGL1 accepts these without an extension. Pixi updates the descriptor's
  // byte count only on a length change, even when the element type changes.
  grid.indexBuffer.data = new Uint16Array(0);
  grid.indexBuffer.data = shorts;
  return grid;
}

// The terrain and its extension cover everything below the shaken
// shoulder. Leave two CSS pixels of overlap for the antialiased edge.
function paperEdge({ world, zoom, h }: SceneryCamera) {
  const lane = world.y + (GROUND_Y - SHOULDER) * zoom + 2;
  return lane > 0 && lane < h ? lane : Infinity;
}

type Light = ReturnType<typeof lightAt>;

/** A plain sprite only knows one colour for the whole sky. */
function flatTint(storm: number, light: Light) {
  const [red, green, blue] = [178, 112, 68].map((loss, i) => {
    const sky = light ? ((light.high[i] ?? 1) + (light.low[i] ?? 1)) / 2 : 1;
    return Math.round(Math.min(1, sky) * (255 - loss * storm));
  });
  return ((red ?? 255) << 16) | ((green ?? 255) << 8) | (blue ?? 255);
}

/**
 * One borrowed illustration, with either its original sprite or the folded
 * print visible. Attached before the sideshow, weather, world and HUD. All
 * geometry, uniform arrays and bind groups stay in place across frames.
 */
export class StageScenery {
  private readonly motion = new SceneryMotion();
  private readonly sheet = new Float32Array(4);
  private readonly plane = new Float32Array(4);
  private prepared = false;
  private painted = false;
  private readonly cloud = new Float32Array([0, 0, 1]);
  private crop?: Texture;
  private readonly channel = new Float32Array(4);
  private readonly ember = new Float32Array(4);
  private readonly high = new Float32Array(4);
  private readonly low = new Float32Array([1, 1, 1, 1]);
  private readonly glow = new Float32Array(4);
  private readonly shader: Shader;
  readonly view: Mesh<MeshGeometry, Shader>;

  private readonly stage: Stage;
  constructor(
    stage: Stage,
    texture: Texture,
    surface: 'live' | 'sample' = 'live',
  ) {
    this.stage = stage;
    const gl = proceduralProgram(PAPER_VERTEX, PAPER_FRAGMENT);
    this.shader = new SceneShader({
      gl,
      resources: {
        uTexture: texture.source,
        paper: {
          uSheet: { value: this.sheet, type: 'vec4<f32>' },
          uPlane: { value: this.plane, type: 'vec4<f32>' },
          uPulse: { value: this.motion.pulse, type: 'vec4<f32>' },
          uWake: { value: this.motion.wake, type: 'vec4<f32>' },
          uCloud: { value: this.cloud, type: 'vec3<f32>' },
          uChannel: { value: this.channel, type: 'vec4<f32>' },
          uEmber: { value: this.ember, type: 'vec4<f32>' },
          uHigh: { value: this.high, type: 'vec4<f32>' },
          uLow: { value: this.low, type: 'vec4<f32>' },
          uGlow: { value: this.glow, type: 'vec4<f32>' },
        },
      },
    });
    this.view = new Mesh({
      label: 'painted-flat',
      // The hidden print never folds. A quad has the same vertex layout
      // and short indices as the live grid, including on WebGL1.
      geometry: surface === 'sample' ? unitMeshQuad(0, 0) : foldingGrid(),
      shader: this.shader,
      texture,
    });
    this.view.visible = false;
    const paper = stage.bgSprites[0];
    paper.texture = texture;
    // The real storm mesh draws before any sprite batch. Match that state
    // on the first frame too, or the driver recompiles on the first gallop.
    stage.background.addChild(this.view, paper, stage.sideshow);
  }

  /** A six-pixel print for the first display pass before the real art has
   * arrived. The caller owns the stage and its two temporary children. */
  static sample(background: Container, texture: Texture) {
    const paper = background.addChild(new Sprite());
    const scenery = new StageScenery(
      {
        background,
        sideshow: background.addChild(new Container()),
        bgSprites: [paper],
        w: 6,
        h: 6,
        world: background,
        zoom: 1,
        reduced: false,
        budget: { density: 1 },
      },
      texture,
      'sample',
    );
    paper.width = paper.height = 6;
    scenery.place(paper);
    scenery.view.visible = true;
    return scenery;
  }

  /** Link here. Some drivers only compile the pipeline on its final surface. */
  prepare(renderer: Renderer) {
    if (this.prepared) return;
    // Only the GL renderer can fold the paper. Always leave the painted
    // sprite on stage when the fallback renderer skips this shader.
    this.view.renderable = 'gl' in renderer;
    if (!('gl' in renderer)) return;
    selectProgram(renderer, this.shader);
    if (this.stage.reduced || this.stage.budget.density < 0.55) return;
    renderer.shader.bind(this.shader, true);
    this.prepared = true;
  }

  restoreGraphics() {
    this.prepared = false;
    this.painted = false;
  }

  /** The gallery owns the full print, even when the sprite uses a shorter view. */
  get print() {
    const texture = this.stage.bgSprites[0].texture;
    return texture === this.crop ? this.view.texture : texture;
  }

  private flat(paper: Sprite, edge: number) {
    const print = this.view.texture;
    const { resolution } = print.source;
    const height =
      Math.ceil(((edge - paper.y) * resolution) / paper.scale.y) / resolution;
    if (!print.noFrame || height >= print.height) return print;
    // Keep the camera and weather registered to the full page. Only the
    // sprite's drawn bounds and matching UVs stop at the next source row.
    const crop = (this.crop ??= new Texture({
      source: print.source,
      frame: print.frame,
      orig: print.orig,
      trim: print.frame.clone(),
      dynamic: true,
    }));
    if (crop.frame.height !== height) {
      crop.frame.height = crop.trim.height = height;
      crop.update();
    }
    return crop;
  }

  draw(s: GameState, stormStrength = 0) {
    const r = this.stage;
    const paper = r.bgSprites[0];
    const print = this.print;
    if (this.view.texture !== print) {
      this.crop?.destroy(false);
      this.crop = undefined;
      this.view.texture = print;
      this.shader.resources.uTexture = print.source;
    }
    const edge = paperEdge(r);
    const storm = Math.min(1, Math.max(0, stormStrength));
    const enabled =
      this.view.renderable &&
      !r.reduced &&
      r.budget.density >= 0.55 &&
      print.noFrame &&
      paper.y + paper.height > 0;
    const light = lightAt(s);
    this.dim(light, s.world === 'farm' ? 0.84 : 0.73);
    const active = enabled && this.folds(s, storm, light);
    const warm = enabled && !active && this.prepared && !this.painted;
    this.view.visible = active || warm;
    paper.visible = !active;
    if (!active) {
      paper.tint = flatTint(storm, light);
      paper.texture = this.flat(paper, edge);
    }
    if (!this.view.visible) return;
    this.place(paper);
    // The flat sprite and projected grid sample different subpixels. Keep
    // idle frames identical across seeks. Exercise a tiny copy on the live
    // framebuffer below one premultiplied colour step, as for the wet lane.
    this.showSurface(warm);
    this.painted = true;
    this.cloud[0] = ((s.sceneTime ?? s.time) * 0.88) % (2 * Math.PI);
    this.cloud[1] = storm;
    this.cloud[2] = warm
      ? 1
      : Math.min(1, Math.ceil((edge * ROWS) / this.view.scale.y) / ROWS);
  }

  /** Whether the bare sprite cannot show this frame. */
  private folds(s: GameState, storm: number, light: Light) {
    return this.motion.sample(this.stage, s) || storm > 0 || !!light;
  }

  private dim(light: Light, horizon: number) {
    this.glow[3] = light ? 1 : 0;
    if (!light) return;
    this.high.set(light.high);
    this.high[3] = light.lamps;
    this.low.set(light.low);
    this.low[3] = horizon;
    this.glow.set(light.glow);
  }

  /** The cloud, lens and rig are all in their final poses by this point. */
  light(shot?: StormShot) {
    if (!shot || !this.view.visible) {
      this.ember[2] = this.ember[3] = 0;
      return;
    }
    const { cloud, crown, tail } = shot;
    const span = this.motion.span;
    this.channel[0] = cloud.x / span;
    this.channel[1] = (cloud.y + cloud.height * 0.254) / span;
    this.channel[2] = crown.x / span;
    this.channel[3] = crown.y / span;
    this.ember[0] = tail.x / span - 0.118;
    this.ember[1] = tail.y / span - 0.021;
    this.ember[2] = shot.returned < 0 ? shot.charge : -shot.charge;
    this.ember[3] = shot.fire;
  }

  private showSurface(warm: boolean) {
    this.view.alpha = warm ? 1 / 4096 : 1;
    if (warm) this.view.scale.set(6);
  }
  private place(p: Sprite) {
    const { w, h } = this.stage;
    const span = this.motion.span;
    const width = p.width;
    const height = p.height;
    const visible = Math.min(h, p.y + height);
    this.view.scale.set(w, visible);
    this.sheet[0] = -p.x / width;
    this.sheet[1] = -p.y / height;
    this.sheet[2] = w / width;
    this.sheet[3] = visible / height;
    const source = p.texture.source;
    this.plane[0] = w / span;
    this.plane[1] = visible / span;
    this.plane[2] = 0.5 / Math.max(1, source.pixelWidth);
    this.plane[3] = 0.5 / Math.max(1, source.pixelHeight);
  }

  /** The application still owns the paper sprite, texture and texture source. */
  dispose() {
    const paper = this.stage.bgSprites[0];
    paper.texture = this.print;
    this.crop?.destroy(false);
    paper.visible = true;
    const grid = this.view.geometry;
    this.shader.destroy();
    this.view.destroy();
    grid.destroy(true);
  }
}
