import { Mesh, type Renderer } from 'pixi.js';
import {
  linkScene,
  proceduralProgram,
  SceneShader,
} from '../shaders/procedural-program';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';
import type { Liquid } from './liquids';
import { PIECES, type Pour } from './pour';

const HASH = `
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
`;

// Tapered capsules melted together with a smooth minimum. The slope of
// that field bends the light, so every neck, bulge and drop is round.
const FRAGMENT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uBox;
uniform vec4 uPath[${PIECES}];
uniform vec4 uGirth[${PIECES}];
uniform vec4 uMix;
uniform vec3 uBase;
uniform vec3 uDeep;
uniform vec3 uShine;
uniform vec3 uVein;
uniform vec3 uInk;

float noise(vec2 p){
  vec2 i=floor(p);
  vec2 f=p-i;
  f=f*f*(3.-2.*f);
  float a=mix(hash(i),hash(i+vec2(1.,0.)),f.x);
  float b=mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x);
  return mix(a,b,f.y);
}

// x is a ring, y the inside of a round cell drifting through the liquid.
vec2 bubbles(vec2 p,float size,float amount){
  vec2 q=p/size;
  vec2 id=floor(q);
  float n=hash(id);
  vec2 c=.5+.22*vec2(sin(n*40.),cos(n*57.));
  float r=.13+.24*fract(n*7.3);
  float d=length(q-id-c);
  float on=step(n,amount);
  return on*vec2(1.-smoothstep(.0,.075,abs(d-r)),1.-smoothstep(r-.05,r+.02,d));
}

void main(){
  vec2 p=uBox.xy+vUV*uBox.zw;
  float time=uMix.x;
  float px=uMix.w;
  p+=1.2*vec2(sin(p.y*.09+time*11.),cos(p.x*.08-time*9.));
  float d=900.;
  float r=12.;
  vec2 g=vec2(0.,-1.);
  vec2 m=vec2(0.);
  for(int i=0;i<${PIECES};i++){
    if(float(i)>=uMix.y)break;
    vec4 s=uPath[i];
    vec4 w=uGirth[i];
    vec2 e=s.zw-s.xy;
    vec2 q=p-s.xy;
    float len=max(length(e),.01);
    e/=len;
    // Lean the nearest point towards the thick end. Its skin is a tangent.
    float grow=clamp((w.y-w.x)/len,-.94,.94);
    float across=e.x*q.y-e.y*q.x;
    float h=clamp((dot(q,e)+abs(across)*grow/sqrt(1.-grow*grow))/len,0.,1.);
    vec2 v=q-e*h*len;
    float rr=max(mix(w.x,w.y,h),.01);
    float l=max(length(v),.001);
    float b=l-rr;
    float k=clamp(rr*1.05,1.2,20.);
    float a=clamp(.5+.5*(d-b)/k,0.,1.);
    float side=across/rr;
    d=mix(d,b,a)-k*a*(1.-a);
    g=mix(g,v/l,a);
    r=mix(r,rr,a);
    m=mix(m,vec2(mix(w.z,w.w,h),side),a);
  }
  if(d>px){finalColor=vec4(0.);return;}
  float line=min(3.4,.7+r*.2);
  float t=clamp(-(d+line*.7)/r,0.,1.);
  vec3 n=normalize(vec3(g*(1.-t),sqrt(t*(2.-t))+.1));
  vec3 base=uBase;
  vec3 deep=uDeep;
  vec2 q=vec2(m.x*.055,m.y*1.25);
  float grain=noise(q*vec2(1.,1.6)+3.);
  float finish=uMix.z;
  float gloss=1.;
  float glow=0.;
  float body=1.;
  vec3 extra=vec3(0.);
  if(finish<.5){
    // Streaks follow the pull, clots darken it, fat floats on top.
    float pull=noise(vec2(m.y*2.3+7.,m.x*.02));
    base=mix(base,deep,smoothstep(.5,.82,pull)*.62);
    base=mix(base,uVein,smoothstep(.6,.86,1.-pull)*.24);
    vec2 fat=bubbles(p+vec2(m.x*.1,0.),19.,.3);
    base=mix(base,uVein,fat.y*.55);
  }else if(finish<1.5){
    float turn=sin(m.x*.105+m.y*1.5+grain*1.4);
    float cut=smoothstep(-.14,.14,turn);
    deep=mix(deep,mix(deep,uVein,.62),cut);
    base=mix(base,uVein,cut);
  }else if(finish<2.5){
    vec2 a=bubbles(p+vec2(0.,time*46.),15.,.62);
    vec2 b=bubbles(p*1.02+vec2(5.,time*74.),8.,.5);
    base=mix(base,uVein,.55*a.y+.35*b.y);
    extra=(uShine-base)*(.75*a.x+.5*b.x);
    base=mix(base,deep,smoothstep(.6,.9,grain)*.4);
  }else if(finish<3.5){
    float crack=abs(noise(p*.075+vec2(0.,m.x*.012))-.5);
    float hot=1.-smoothstep(.03,.13,crack-.05*sin(time*9.+m.x*.04));
    base=mix(deep*1.5,mix(base,uVein,hot*hot),hot);
    glow=hot;
    gloss=.25;
  }else if(finish<4.5){
    // Flat facets instead of a round skin.
    vec2 id=floor(p*mat2(.075,.03,-.036,.07)+.3*vec2(sin(p.y*.2),cos(p.x*.17)));
    float f=hash(id);
    n=normalize(n+.75*vec3(f-.5,hash(id+7.)-.5,.1));
    base=mix(base,deep,smoothstep(.3,0.,f)*.5);
    base=mix(base,uVein,smoothstep(.62,1.,f)*.75);
    extra=uShine*step(.93,hash(id+floor(time*9.)))*.55;
  }else if(finish<5.5){
    float cloud=noise(p*.035+vec2(m.x*.012,time*.7));
    base=mix(mix(deep,base,.35+.65*cloud),uVein,smoothstep(.58,.86,cloud)*.75);
    vec2 cell=floor(p/6.5);
    vec2 f=abs(p/6.5-cell-.5);
    float star=hash(cell);
    float spike=1.-smoothstep(.0,.42,f.x+f.y+4.*f.x*f.y);
    extra=uShine*spike*step(.8,star)*(.55+.45*sin(time*13.+star*60.));
  }else if(finish<6.5){
    vec2 a=bubbles(p+vec2(m.x*.12,0.),22.,.7);
    base=mix(base,deep,a.y*.8);
    extra=(uShine-base)*a.x*.4*step(0.,g.y);
    base=mix(base,uVein,smoothstep(.68,.76,noise(p*.06+9.))*.8);
  }else if(finish<7.5){
    // A small world hangs upside down in every drop.
    float up=n.y+.13*sin(m.x*.06+n.x*3.);
    float sky=smoothstep(-.75,-.1,up)*(1.-smoothstep(-.06,.02,up));
    float land=smoothstep(.3,.8,up);
    base=mix(deep,uShine,sky*.62);
    base=mix(base,uBase,.45+.4*land);
    base=mix(base,uVein,smoothstep(.62,.72,grain)*.72);
    extra=.16*cos(6.28*(up*1.4+m.x*.004)+vec3(0.,2.1,4.2));
  }else{
    float rim=1.-n.z;
    base=mix(deep,base,.25+.75*rim);
    base=mix(base,uVein,smoothstep(.52,.72,noise(p*.05+vec2(m.x*.01,time)))*.7);
    extra=uShine*smoothstep(.55,.95,rim)*.34;
    body=.8+.2*rim;
  }
  float lit=dot(n,vec3(-.46,-.66,.6));
  vec3 c=mix(deep,base,smoothstep(-.2,.26,lit));
  c=mix(c,mix(base,uShine,.4),smoothstep(.76,.95,lit)*.5*gloss);
  float bounce=dot(n,normalize(vec3(.62,.5,.4)));
  c=mix(c,mix(base,uShine,.3),smoothstep(.86,.97,bounce)*.5);
  float glint=smoothstep(.945,.972,dot(n,normalize(vec3(-.42,-.6,.68))));
  c=mix(c,uShine,glint*gloss*smoothstep(1.6,4.,r));
  c=mix(c,deep*.72,(1.-smoothstep(.0,.3,t))*.55*body);
  c=mix(c+extra,mix(uBase,uVein,glow),glow*.85);
  float skin=1.-smoothstep(-line-px,-line+px,d);
  c=mix(uInk,clamp(c,0.,1.),skin);
  float alpha=(1.-smoothstep(-px,px,d))*mix(1.,body,skin);
  finalColor=vec4(c*alpha,alpha)*vColor;
}
`;

function program() {
  return proceduralProgram(SCENE_MESH_VERTEX, FRAGMENT, HASH);
}

/** Compile the liquid while the course is still loading. */
export function linkFluid(renderer: Renderer) {
  linkScene(renderer, program());
}

function paint(target: Float32Array, color: number) {
  target[0] = ((color >> 16) & 255) / 255;
  target[1] = ((color >> 8) & 255) / 255;
  target[2] = (color & 255) / 255;
}

const vec3 = () => ({ value: new Float32Array(3), type: 'vec3<f32>' });
const table = () => ({
  value: new Float32Array(PIECES * 4),
  type: 'vec4<f32>',
  size: PIECES,
});

function sheet() {
  return new Mesh({
    label: 'poured-liquid',
    geometry: unitMeshQuad(0, 0),
    visible: false,
    shader: new SceneShader({
      gl: program(),
      resources: {
        fluid: {
          uBox: { value: new Float32Array(4), type: 'vec4<f32>' },
          uPath: table(),
          uGirth: table(),
          uMix: { value: new Float32Array(4), type: 'vec4<f32>' },
          uBase: vec3(),
          uDeep: vec3(),
          uShine: vec3(),
          uVein: vec3(),
          uInk: vec3(),
        },
      },
    }),
  });
}

/** One connected body of liquid on its own tightly cropped quad. */
export class Fluid {
  readonly view = sheet();
  private filled?: Liquid;

  /** `x` and `y` are the pour's origin on the screen. */
  draw(
    pour: Pour,
    liquid: Liquid,
    at: { x: number; y: number; zoom: number; time: number; screen?: number },
  ) {
    const { view } = this;
    const fluid = view.shader?.resources.fluid;
    view.visible = pour.count > 0;
    if (!view.visible || !fluid) return;
    const u = fluid.uniforms;
    const left = pour.left - 5;
    const top = pour.top - 5;
    const wide = pour.right - left + 5;
    const high = pour.bottom - top + 5;
    view.position.set(at.x + left * at.zoom, at.y + top * at.zoom);
    view.scale.set(wide * at.zoom, high * at.zoom);
    u.uBox.set([left, top, wide, high]);
    u.uPath.set(pour.path);
    u.uGirth.set(pour.girth);
    const soft = 0.7 / (at.zoom * (at.screen ?? 1));
    u.uMix.set([at.time, pour.count, liquid.finish, soft]);
    if (this.filled === liquid) return;
    this.filled = liquid;
    paint(u.uBase, liquid.base);
    paint(u.uDeep, liquid.deep);
    paint(u.uShine, liquid.shine);
    paint(u.uVein, liquid.vein);
    paint(u.uInk, liquid.ink);
  }

  dispose() {
    this.view.shader?.destroy();
    this.view.geometry.destroy();
    this.view.destroy();
  }
}
