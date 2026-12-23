import type { Matinee } from '../../acts/openings';
import { Mesh } from 'pixi.js';
import {
  proceduralProgram,
  SceneShader,
} from '../../effects/shaders/procedural-program';
import {
  SCENE_MESH_VERTEX,
  unitMeshQuad,
} from '../../effects/shaders/scene-mesh';

// One selected fragment goes to the driver. No switch over all twenty
// performances and no backdrop copy, full-screen pass or depth texture.
// All distances are in local half-widths. The sole derivative is the
// known pixel pitch, so ES 1.00 needs no derivatives extension.
const press = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uAct;
uniform vec4 uGag;

const float PI = 3.141593;
const vec3 dark=vec3(.153,.034,.114);
const vec3 plum=vec3(.33,.092,.25);
const vec3 gold=vec3(1.,.663,.068);
const vec3 lemon=vec3(1.,.933,.347);
const vec3 red=vec3(.94,.109,.209);
const vec3 coral=vec3(1.,.413,.321);
const vec3 bubble=vec3(1.,.37,.666);
const vec3 milk=vec3(1.,.962,.844);
const vec3 ice=vec3(.275,.894,.995);
const vec3 lake=vec3(.032,.346,.65);
const vec3 orchid=vec3(.606,.333,.889);
const vec3 lime=vec3(.69,.922,.152);
const vec3 foam=vec3(.524,1.,.78);

float soft(float d){ return 1.-smoothstep(-uGag.x,uGag.x,d); }
float box(vec2 p,vec2 h,float r){
  vec2 d=abs(p)-h+r;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-r;
}
float oval(vec2 p,vec2 h){return (length(p/h)-1.)*min(h.x,h.y);}
float line(vec2 p,vec2 a,vec2 b) {
  vec2 v=b-a;
  return length(p-a-v*clamp(dot(p-a,v)/max(.0001,dot(v,v)),0.,1.));
}
vec2 spin(vec2 p,float a){
  float s=sin(a),c=cos(a);
  return mat2(c,-s,s,c)*p;
}
vec2 mirror(vec2 p){return vec2(abs(p.x),p.y);}
void coat(inout vec4 c, vec3 tone, float alpha){
  float a=clamp(alpha,0.,1.);
  c=vec4(tone*a,a)+c*(1.-a);
}
void fill(inout vec4 c, float d, vec3 shade){coat(c,shade,soft(d));}
void cel(inout vec4 c,float d,vec3 shade){
  vec3 rim=mix(shade*.74,shade,smoothstep(.01,.047,-d));
  fill(c,d-.021,dark);
  fill(c,d,rim);
}
void glint(inout vec4 c,vec2 p,float r){
  vec2 a=abs(p);
  float s=(a.x+a.y)*.46+min(a.x,a.y)*1.68;
  fill(c, max(s-.45*r, length(a)-r),milk);
}
void main(){
  vec2 p = (vUV-.5)*2.;
  vec4 c=vec4(0.);
  float t = uAct.x;
  float pull=uAct.y;
  float hit=uAct.z;
  float done=uAct.w;
  float fail=uGag.y;
  float clean=uGag.z;
  float cheer=uGag.w;
  vec3 goo=mix(red,ice,clean);
  vec3 foamTip=mix(coral,milk,clean);
  vec2 a=mirror(p);
`;
const seal = `
  float trim=1.-smoothstep(.93,.995,max(a.x,abs(p.y)));
  c.rgb=mix(c.rgb,c.a*lemon,cheer*.207);
  c.rgb=mix(c.rgb,c.a*lake,fail*.235);
  finalColor=c*(trim*vColor);
}
`;

/** A single local, premultiplied stage with two four-float uniform groups. */
export function matineeMesh(id: Matinee, ink: string) {
  return new Mesh({
    label: 'opening-' + id,
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, press + ink + seal),
      resources: {
        cue: {
          uAct: { value: new Float32Array(4), type: 'vec4<f32>' },
          uGag: {
            value: new Float32Array([0.006, 0, 0, 0]),
            type: 'vec4<f32>',
          },
        },
      },
    }),
  });
}
