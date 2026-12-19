import { Mesh, type Renderer } from 'pixi.js';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';
import {
  proceduralProgram,
  SceneShader,
  selectProgram,
} from '../shaders/procedural-program';
import { frameJaw, magnify } from '../../renderer/magnifier';
import type { GameState } from '../../game-state';

// Bevel normals around the rim catch two strips of warm stage light.
// A cool reflection behind the subject is deliberately translucent, so
// the travelling scenery and even the weather show through it.
const BRASS = `
in vec2 vUV;
in vec4 vColor;
uniform float uSwing;
uniform float uWarm;
uniform float uEdge;
out vec4 finalColor;

float soft(float a,float d) {
  return smoothstep(a-uEdge,a+uEdge,d);
}

vec3 rim(vec2 p,float r,vec3 ink){
  vec2 radial=p/max(r,.001);
  float slope=clamp((r-.910)*15.,-1.,1.);
  vec3 n=vec3(radial*slope,sqrt(max(0.,1.-slope*slope)));
  vec3 light=normalize(vec3(-.46+uSwing,-.54,.60));
  float key=max(0.,dot(n,light));
  float back=max(0.,dot(n,vec3(.56,.70,.44)));
  float glint=pow(key,13.)+.78*pow(back,17.);
  vec3 metal=mix(vec3(.61,.215,.071),vec3(1.,.79,.19),key+.54*back);
  metal+=vec3(1.,.89,.70)*glint;
  metal+=vec3(.17,.068,.015)*smoothstep(.60,1.,radial.x*.7-radial.y*.7);
  return mix(ink,metal,soft(.845,r)*(1.-soft(.968,r)));
}

void main(){
  vec2 p=(vUV-.5)*2.19;
  float r=length(p);
  vec3 ink=vec3(.201,.069,.19);
  float squat=length(p-vec2(.008,.048));
  float shadow=(1.-soft(1.002,squat))*.48;
  float inside=1.-soft(.802,r);
  float edge=1.-soft(1.,r);
  float refl=length((p+vec2(.13-uSwing*.3,.11))*vec2(1.,1.06));
  float crescent=1.-smoothstep(.018,.049,abs(refl-.582));
  float window=crescent*(1.-smoothstep(-.66,-.14,p.x+p.y));
  vec3 glass=mix(vec3(.016,.18,.24),vec3(.365,.82,.93),.54-.54*p.y);
  glass=mix(glass,vec3(.99,.605,.23),.43*uWarm);
  glass+=.17*vec3(.09,.72,1.)*smoothstep(.43,.80,r);
  float glint=1.-smoothstep(.031,.069,length(p-vec2(.28,.543+uSwing*.19)));
  glass=mix(glass,vec3(1.,1.,.92),window+.78*glint);
  vec4 behind=vec4(ink*shadow,shadow);
  vec4 face=vec4(rim(p,r,ink),1.);
  float alpha=.46+.29*smoothstep(.28,.84,r)+window*.22;
  face=mix(face,vec4(glass*alpha,alpha),inside);
  finalColor=mix(behind,face,edge)*vColor;
}
`;

/** A single small quad behind the real sprites. No copy of the framebuffer
 * and no enlarging a pre-rasterised image of an eight-pixel rider. */
export class Monocle {
  readonly view = new Mesh({
    label: 'brass-monocle',
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, BRASS),
      resources: {
        glass: {
          uSwing: { value: 0, type: 'f32' },
          uWarm: { value: 0, type: 'f32' },
          uEdge: { value: 0.015, type: 'f32' },
        },
      },
    }),
    visible: false,
  });
  private prepared = false;

  prepare(renderer: Renderer) {
    if (this.prepared || !('gl' in renderer) || !this.view.shader) return;
    selectProgram(renderer, this.view.shader);
    renderer.shader.bind(this.view.shader, true);
    this.prepared = true;
  }

  restoreGraphics() {
    this.prepared = false;
  }

  draw(
    r: Parameters<typeof magnify>[0] & { reduced: boolean },
    s: GameState,
    crash: boolean,
  ) {
    const mesh = this.view;
    mesh.visible = false;
    if (!crash || !s.wreck || !r.framing || !mesh.shader) return s;
    const p = magnify(r, s.wreck);
    const posed = frameJaw(r, p?.wreck ?? s.wreck);
    if (!p) return posed === s.wreck ? s : { ...s, wreck: posed };
    const { radius, alpha, wreck: w } = p;
    const hit = w.show?.lastTap;
    const u = mesh.shader.resources.glass.uniforms;
    u.uSwing = r.reduced ? 0 : 0.17 * Math.sin(w.time * 3.4);
    u.uWarm =
      hit && hit.grade !== 'early' ? Math.max(0, 1 - (w.time - hit.at) * 3) : 0;
    u.uEdge = 0.84 / radius;
    r.framing.loupe = radius;
    mesh.visible = alpha > 0.01;
    mesh.alpha = alpha;
    mesh.position.set(w.focusX, w.focusY);
    mesh.scale.set((2.19 * radius) / r.zoom);
    return { ...s, wreck: posed };
  }

  dispose() {
    this.view.shader?.destroy();
    this.view.geometry.destroy();
    this.view.destroy();
  }
}
