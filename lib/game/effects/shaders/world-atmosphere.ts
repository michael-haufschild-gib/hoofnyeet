import { Container, Mesh, MeshGeometry, type Renderer } from 'pixi.js';
import { ATMOSPHERE_LIGHT, atmosphereLight } from './atmosphere-light';
import { WEATHER_VERTEX, weatherVertex } from './atmosphere-motion';
import { VENUE_INKS } from './venue-light';
import { VENUE_CARDS } from './venue-motion';
import { ROAD_CARDS } from './road/motion';
import { ROAD_INKS } from './road/light';
import { sceneVertex, unitMeshQuad } from './scene-mesh';
import {
  linkScene,
  proceduralProgram,
  SceneShader,
  selectProgram,
} from './procedural-program';
import type { WorldId } from '../../content';
import { prepareMesh } from './prepare-pipelines';

const SKY: Record<WorldId, number> = {
  farm: 0,
  candy: 1,
  carnival: 2,
  office: 3,
  moon: 4,
  afterlife: 5,
  reef: 6,
  feast: 7,
  jurassic: 8,
  opera: 9,
  gut: 10,
  clock: 11,
  glue: 12,
  chapel: 13,
  vault: 14,
  radio: 15,
  hatchery: 16,
  uranus: 17,
  morgue: 18,
  flume: 19,
  aviary: 20,
  crypt: 21,
  noon: 22,
  nebula: 23,
};

// Slot nebulaStarfallVeil and spotlightSweep techniques, adapted to a single
// background mesh. No source texture, filter framebuffer, independent clock,
// flashing fullscreen color, or shader pass over the pony and controls.
const WEATHER_HASH = `
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;

// Candy's swish starts at .30 and its bubbles at .35. Stop just short at
// 19/64, exact even in mediump. The sampling plane stays in full sky UVs.
const SKY_VERTEX = sceneVertex(
  'skyCorner(aPosition)',
  `
uniform mediump float uWorld;
vec2 skyCorner(vec2 p){
  if(uWorld==${SKY.candy}.)p.y=max(p.y,.296875);
  return p;
}
`,
  'skyCorner(aUV)',
);

const FRAGMENT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uTime;
uniform mediump float uWorld;
uniform float uAspect;
uniform float uDrift;
uniform float uDetail;

float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float veil(vec2 p) {
  float n = noise(p)*0.57;
  n += noise(p*2.03+vec2(6.11,-9.27))*0.28;
  if (uDetail>0.75) n += noise(p*4.09+vec2(-3.8,7.1))*0.14;
  return n;
}
float beam(vec2 uv,float origin,float phase,float swing,float width) {
  vec2 d=vec2((uv.x-origin)*uAspect,uv.y-1.09);
  float angle=atan(d.x,-d.y)-sin(uTime*0.22+phase)*swing;
  float offset=angle/width;
  float cone=exp(-offset*offset);
  return cone*(1.0-smoothstep(0.1,1.65,length(d)));
}
void main() {
  vec2 uv=vUV;
  float t=uTime, drift=uDrift;
  vec3 color=vec3(1.0,0.92,0.65);
  float alpha=0.0;
  if (uWorld<0.5) {
    // Soft diagonal afternoon light, with sparse drifting pollen.
    float ray=pow(max(0.0,sin(uv.x*11.0+uv.y*4.3+t*0.065)),12.0);
    alpha=ray*0.065*(1.0-uv.y*0.45);
    vec2 grid=vec2(uv.x*uAspect*26.0+drift,uv.y*26.0+t*0.085);
    vec2 cell=floor(grid), point=fract(grid)-0.5;
    float pollen=exp(-dot(point,point)*145.0)*step(0.91,hash(cell));
    alpha+=pollen*0.23*(0.6+0.4*sin(t*0.7+hash(cell)*6.28));
  } else if (uWorld<1.5) {
    float wave=sin(uv.x*15.0+sin(uv.y*9.0-t*0.18)*1.6+drift*0.2);
    float swish=pow(max(0.0,wave),7.0);
    alpha=swish*smoothstep(0.3,0.85,uv.y)*0.09;
    color=mix(vec3(1.0,0.74,0.67),vec3(1.0,0.96,0.8),swish);
    vec2 grid=vec2(uv.x*uAspect*18.0-drift,uv.y*18.0+t*0.2);
    vec2 cell=floor(grid), local=fract(grid)-0.5;
    float circle=length(local);
    float bubble=(1.0-smoothstep(0.07,0.09,abs(circle-0.18)))*step(0.965,hash(cell));
    alpha+=bubble*smoothstep(0.35,0.7,uv.y)*0.14;
  } else if (uWorld<2.5) {
    float a=beam(uv,0.16,0.3,0.32,0.11);
    float b=beam(uv,0.82,2.1,0.38,0.085);
    float c=beam(uv,0.55,4.2,0.18,0.075);
    alpha=(a+b+c)*0.145;
    color=mix(vec3(1.0,0.72,0.54),vec3(0.63,0.78,1.0),clamp(b/(a+b+c+0.0001),0.0,1.0));
  } else if (uWorld<3.5) {
    float stripe=fract(uv.x*3.0+uv.y*0.6+drift*0.018);
    float window=smoothstep(0.2,0.25,stripe)*(1.0-smoothstep(0.48,0.57,stripe));
    alpha=window*smoothstep(0.1,0.7,uv.y)*0.055;
    color=vec3(0.83,1.0,0.85);
    vec2 grid=vec2(uv.x*uAspect*24.0+t*0.04,uv.y*24.0-t*0.13);
    vec2 local=fract(grid)-0.5;
    alpha+=exp(-dot(local,local)*150.0)*step(0.94,hash(floor(grid)))*0.18;
  } else if (uWorld<4.5) {
    vec2 flow=vec2(uv.x*uAspect*2.0+drift*0.04,uv.y*2.5);
    float n=veil(flow+vec2(t*0.018,-t*0.014));
    float curtain=pow(max(0.0,sin(uv.y*8.0+n*3.5+uv.x*2.0)),5.0);
    alpha=curtain*(1.0-smoothstep(0.4,0.94,uv.y))*0.16;
    color=mix(vec3(0.4,0.98,0.87),vec3(0.7,0.48,1.0),n);
    vec2 stars=vec2(uv.x*uAspect*38.0+drift*0.025,uv.y*38.0);
    vec2 local=fract(stars)-0.5;
    float seed=hash(floor(stars));
    float star=exp(-dot(local,local)*170.0)*step(0.985,seed);
    alpha+=star*(0.35+0.15*sin(t*0.75+seed*25.0));
    color=mix(color,vec3(0.94,0.97,1.0),star);
  } else {
    float bend=sin(uv.x*5.0+t*0.18)+sin(uv.x*9.0-t*0.12)*0.4;
    float ribbon=pow(max(0.0,sin(uv.y*19.0+bend+drift*0.025)),10.0);
    alpha=ribbon*smoothstep(0.25,0.85,uv.y)*0.1;
    float n=veil(vec2(uv.x*uAspect*3.0+t*0.018,uv.y*3.0-t*0.04));
    alpha+=smoothstep(0.46,0.79,n)*0.07;
    color=mix(vec3(0.55,1.0,0.9),vec3(0.8,0.67,1.0),n);
  }
  alpha=clamp(alpha,0.0,0.24)*(1.0-smoothstep(0.9,1.0,uv.y));
  finalColor=vec4(color*alpha,alpha)*vColor;
}
`;

// Three light strips, fourteen local figures and twenty-three tiny motes.
// The vertex stage moves each piece. The buffers never change after upload.
function atmosphereBatch() {
  const count = 40;
  const positions = new Float32Array(count * 8);
  const uvs = new Float32Array(count * 8);
  const indices = new Uint16Array(count * 6);
  const corners = [0, 0, 1, 0, 1, 1, 0, 1];
  for (let i = 0; i < count; i++) {
    const base = i * 4;
    positions.set(corners, i * 8);
    const seed = ((i + 0.5) * 0.618033989) % 1;
    for (let j = 0; j < 4; j++) {
      uvs[2 * (base + j)] = i;
      uvs[2 * (base + j) + 1] = seed;
    }
    indices.set([base, base + 1, base + 2, base, base + 2, base + 3], i * 6);
  }
  // Pixi types the constructor for 32-bit indices. Keep WebGL1's native width.
  const batch = new MeshGeometry({
    positions,
    uvs,
    indices: new Uint32Array(0),
  });
  batch.indexBuffer.data = indices;
  return batch;
}

// Some WebGL1 drivers evaluate both sides of a uniform branch. Keep the
// original fullscreen shader intact. Assemble and link the new cast only
// on its first course, out of the earlier tours' fragment programs.
function source(slot: number) {
  if (slot >= SKY.morgue)
    return proceduralProgram(
      weatherVertex(ROAD_CARDS),
      atmosphereLight(ROAD_INKS),
    );
  if (slot >= SKY.glue)
    return proceduralProgram(
      weatherVertex(VENUE_CARDS),
      atmosphereLight(VENUE_INKS),
    );
  if (slot >= SKY.reef)
    return proceduralProgram(WEATHER_VERTEX, ATMOSPHERE_LIGHT);
  return proceduralProgram(SKY_VERTEX, FRAGMENT, WEATHER_HASH);
}

/** Later circuits use a different vertex layout from the display probe. */
export function linkAtmosphere(renderer: Renderer, world: WorldId) {
  if (SKY[world] >= SKY.reef) linkScene(renderer, source(SKY[world]));
}

function weatherProgram(slot: number, geometry: MeshGeometry) {
  const gl = source(slot);
  const field = slot >= SKY.reef ? new Float32Array([1, 1, 0, 0]) : null;
  const print = slot >= SKY.glue ? new Float32Array([0, 0, 1, 1]) : null;
  const shader = new SceneShader({
    gl,
    resources: {
      weather: {
        uWorld: { value: slot, type: 'f32' },
        uAspect: { value: 1, type: 'f32' },
        uDetail: { value: 1, type: 'f32' },
        ...(print ? { uPrint: { value: print, type: 'vec4<f32>' } } : {}),
        ...(field
          ? { uField: { value: field, type: 'vec4<f32>' } }
          : {
              uTime: { value: 0, type: 'f32' },
              uDrift: { value: 0, type: 'f32' },
            }),
      },
    },
  });
  return {
    geometry,
    shader,
    field,
    print,
    detail: gl.preferredFragmentPrecision === 'highp' ? 1 : 0.55,
    prepared: false,
    displayed: false,
  };
}

interface Backdrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Use the very same crop as the painted backdrop. A separately rendered
// sky defaults to the full print. Never keep the previous course's pan.
function positionPrint(
  print: Float32Array,
  width: number,
  height: number,
  backdrop?: Backdrop,
) {
  print[0] = backdrop?.x ?? 0;
  print[1] = backdrop?.y ?? 0;
  print[2] = backdrop?.width ?? width;
  print[3] = backdrop?.height ?? height;
}

/**
 * A single background mesh placed behind all actors. The original six skies
 * use their existing quad. Later casts share the same small static batch,
 * with one program per circuit. All take the recorded clock and CSS pixels.
 * The lowest density skips the draw entirely.
 */
export class WorldAtmosphere {
  private readonly first = weatherProgram(SKY.farm, unitMeshQuad(0, 0));
  private batch?: MeshGeometry;
  private readonly circuits = [this.first];
  private active = this.first;
  readonly view = new Mesh({
    label: 'world-atmosphere',
    geometry: this.first.geometry,
    shader: this.first.shader,
  });

  private sky(world: WorldId) {
    const circuit = Math.floor(SKY[world] / 6);
    return (this.circuits[circuit] ??= weatherProgram(
      6 * circuit,
      (this.batch ??= atmosphereBatch()),
    ));
  }

  update(
    world: WorldId,
    time: number,
    width: number,
    ground: number,
    cameraX: number,
    reduced: boolean,
    density: number,
    backdrop?: Backdrop,
  ) {
    const height = Math.max(1, ground);
    this.view.scale.set(width, height);
    this.view.alpha = density < 1 ? 0.65 : 1;
    this.view.visible = density >= 0.55;
    if (!this.view.visible) return;

    const sky = this.sky(world);
    if (sky !== this.active) {
      this.view.geometry = sky.geometry;
      this.view.shader = sky.shader;
      this.active = sky;
    }
    const u = sky.shader.resources.weather.uniforms;
    u.uWorld = SKY[world];
    u.uAspect = width / height;
    if (sky.print) positionPrint(sky.print, width, height, backdrop);
    const clock = reduced ? 0 : time;
    if (sky.field) {
      // Keep the single-pixel offsets stable even on long recordings.
      // All turns and traversals are integral over the 64 second loop.
      u.uDetail = Math.min(density, sky.detail);
      sky.field[0] = Math.max(1, width);
      sky.field[1] = height;
      sky.field[2] = (clock % 64) / 64;
      sky.field[3] = reduced ? 0 : cameraX / 4200;
    } else {
      u.uDetail = density;
      u.uTime = clock;
      u.uDrift = cameraX / 4200;
    }
  }

  /** Submit the new display pipeline once under the course loader.
   * Some drivers compile separate code for the canvas and render textures.
   * Keep the probe entirely outside the screen and never clear the frame. */
  primeDisplay(renderer: Renderer, world: WorldId) {
    if (SKY[world] < SKY.reef || !('gl' in renderer)) return false;
    const sky = this.sky(world);
    if (sky.displayed) return false;
    const container = new Container();
    try {
      selectProgram(renderer, sky.shader);
      const probe = new Mesh({ geometry: sky.geometry, shader: sky.shader });
      probe.position.set(-16, -16);
      probe.scale.set(6);
      container.addChild(probe);
      renderer.render({ container, clear: false });
      renderer.gl.flush();
      sky.displayed = true;
      return true;
    } finally {
      container.destroy({ children: true });
    }
  }

  prepare(renderer: Renderer, world?: WorldId) {
    const sky = world ? this.sky(world) : this.active;
    if (sky.prepared) return;
    // A player can still see the last course while the next one loads.
    const target =
      sky === this.active
        ? this.view
        : new Mesh({
            geometry: sky.geometry,
            shader: sky.shader,
          });
    try {
      prepareMesh(renderer, target);
      sky.prepared = true;
    } finally {
      if (target !== this.view) target.destroy();
    }
  }
  restoreGraphics() {
    for (const sky of this.circuits) {
      if (!sky) continue;
      sky.prepared = false;
      sky.displayed = false;
    }
  }
  dispose() {
    this.view.destroy();
    for (const sky of this.circuits) {
      sky?.shader.destroy();
    }
    this.first.geometry.destroy(true);
    this.batch?.destroy(true);
  }
}
