import { Mesh, type Renderer } from 'pixi.js';
import { burningBoost } from '../../catalogue/encores/banking';
import type { CrashFrame } from '../../catalogue/wreck';
import { jetPose } from '../motion/boost';
import {
  linkScene,
  proceduralProgram,
  SceneShader,
  selectProgram,
} from './procedural-program';
import { SCENE_MESH_VERTEX, unitMeshQuad } from './scene-mesh';

// The till has been plumbed into the exhaust. At most one little disc is
// evaluated per fragment, however long the trail or rich the programme.
const FRAGMENT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uBurn;
uniform float uEdge;
const vec3 ink=vec3(.235,.052,.18);
const vec3 milk=vec3(1.,1.,.84);

float soft(float r,float edge,float d){
  return 1.-smoothstep(r-edge,r+edge,d);
}

// Enamel ridges, a travelling reflection and the mint's tiny porcine seal.
vec4 brass(vec2 p,float side,float a){
  vec2 q=p;
  q.x/=max(.24,abs(side));
  float r=length(q);
  float shine=soft(.14,.089,abs(q.x-q.y*.39+side*.51));
  vec2 nose=vec2(abs(q.x),q.y)*vec2(.82,1.13);
  float snout=soft(.412,a,length(nose));
  float holes=soft(.114,a*.7,length((nose-vec2(.165,0.))*vec2(1.14,.68)));
  float lip=soft(.77,a,r)-soft(.656,a,r);
  vec3 body=mix(vec3(1.,.42,.023),vec3(1.,.946,.125),.5-.5*q.y);
  body=mix(body,vec3(.79,.221,.004),max(lip,snout*.71));
  body=mix(body,ink,holes);
  body+=vec3(1.,.86,.64)*max(shine*.73,soft(.069,a,abs(r-.859))*.6);
  float edge=soft(1.,a,r);
  return vec4(mix(ink,body,soft(.856,a,r)),edge);
}
void main(){
  float aspect=uBurn.x;
  float time=uBurn.y;
  float force=uBurn.z;
  float density=uBurn.w;
  float x=vUV.x;
  float y=vUV.y-.5;
  float arc=x*aspect;
  float phase=arc*7.6-time*18.;
  float spread=smoothstep(.0,.435,x);
  float narrow=1.-smoothstep(.5,1.,x);
  float swell=sin(phase);
  float fold=.025*spread*swell;
  float wave=sin(phase*.68-1.88);
  float plume=.78+.27*force+.14*wave;
  float jet=.054+(.093+.055*swell)*spread;
  float d=abs(y-fold)/plume;
  float shaft=soft(jet*(1.-.38*x),uEdge+.016,d);
  float hot=soft(.06+.03*wave,.029,d);
  float fog=soft(.215+.128*spread,.082,d);
  float surf=abs(y-.173*spread*wave);
  float twist=soft(.018+.013*force,.011+uEdge,surf);
  float roll=arc*1.735-time*4.05;
  float squash=soft(.26,.149,abs(fract(roll)-.5));
  vec3 wax=mix(vec3(.977,.037,.28),vec3(.32,.079,1.),force);
  vec3 fire=mix(vec3(1.,.555,.017),vec3(.023,.94,1.),force);
  vec3 c=mix(wax,fire,shaft);
  c=mix(c,milk,max(hot,twist*.88));
  float alpha=max(.53*fog,max(shaft,twist*.96));
  if(density>.5){
    float tracks=abs(y)-(.215+.13*spread);
    float hair=soft(.005,.011,abs(tracks))*squash;
    alpha=max(alpha,hair*.84);
    c+=hair*vec3(.27,.84,1.);
  }
  // A coin turns broadside on every other bend. The cell centre sets its
  // height so the engraving can't shear as the billow passes underneath.
  float centre=(floor(roll)+.5+time*4.05)/1.735;
  float rollAt=centre*6.18-time*10.;
  float level=.195*sin(rollAt)*spread;
  float radius=.124+.027*force;
  vec2 p=vec2(arc-centre,y-level)/radius;
  if(abs(p.x)<1.19 && abs(p.y)<1.19){
    float face=density>.5?cos(rollAt*.62):1.;
    vec4 medal=brass(p,face,uEdge/radius);
    c=mix(c,medal.rgb,medal.a);
    alpha=max(alpha,medal.a);
  }
  alpha*=smoothstep(.0,.069,x)*narrow;
  finalColor=vec4(clamp(c,0.,1.)*alpha,alpha)*vColor;
}
`;

/** Queue the opening course's turbo program before its first bind. */
export function linkJet(renderer: Renderer) {
  linkScene(renderer, proceduralProgram(SCENE_MESH_VERTEX, FRAGMENT));
}

interface Frame {
  budget: { density: number };
  world: { x: number };
  zoom: number;
  reduced: boolean;
}

/** An exhaust anchored to the controlled body behind the magnifying glass.
 * One shader and one short-index quad. Rewinds need no particle history. */
export class CoinJet {
  readonly view = new Mesh({
    label: 'pig-turbo',
    geometry: unitMeshQuad(0, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, FRAGMENT),
      resources: {
        till: {
          uBurn: { value: new Float32Array([1, 0, 0, 1]), type: 'vec4<f32>' },
          uEdge: { value: 0.007, type: 'f32' },
        },
      },
    }),
    visible: false,
  });
  private warmed = false;
  prepare(renderer: Renderer) {
    if (this.warmed || !('gl' in renderer) || !this.view.shader) return;
    selectProgram(renderer, this.view.shader);
    renderer.shader.bind(this.view.shader, true);
    this.warmed = true;
  }
  restoreGraphics() {
    this.warmed = false;
  }
  draw(r: Frame, w: CrashFrame | null) {
    const mesh = this.view;
    mesh.visible = false;
    const bank = w?.show?.bank;
    const receipt = bank && burningBoost(bank);
    if (!receipt || !w || !mesh.shader) return;
    const pos = r.world.x + w.focusX * r.zoom;
    const jet = jetPose(
      receipt,
      w.time - receipt.at,
      pos,
      r.budget.density,
      r.reduced,
    );
    if (!jet) return;
    mesh.position.set(w.focusX, w.focusY);
    mesh.scale.set(-jet.length / r.zoom, jet.height / r.zoom);
    mesh.rotation = r.reduced
      ? 0
      : Math.max(
          -0.23,
          Math.min(
            0.23,
            Math.atan2(w.velocityY ?? 0, Math.max(1, w.velocityX ?? 0)),
          ),
        );
    mesh.alpha = jet.alpha;
    const u = mesh.shader.resources.till.uniforms;
    u.uBurn[0] = jet.length / jet.height;
    u.uBurn[1] = jet.clock;
    u.uBurn[2] = jet.power;
    u.uBurn[3] = r.budget.density;
    u.uEdge = 0.86 / jet.height;
    mesh.visible = true;
  }
  dispose() {
    this.view.shader?.destroy();
    this.view.geometry.destroy();
    this.view.destroy();
  }
}
