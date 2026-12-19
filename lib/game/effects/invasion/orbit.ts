import { Mesh, MeshGeometry, type Texture } from 'pixi.js';
import { smoothStep } from '../../weather/clock';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import { atlasBox, SCENE_MESH_VERTEX } from '../shaders/scene-mesh';
import type { Supper } from './supper';

// One local octagon, one sample from the booked atlas. All distances are
// fractions of Saturn's cell. In particular a mouth edge is not a texel
// offset into the neighbouring pilot or the steak underneath.
const ORBIT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPlanet;
uniform vec4 uBox;
uniform vec4 uBeat;   // opening, recoil, sneeze, embarrassment
uniform vec4 uBelly;  // squeeze, strain, fullness, tongue reach
uniform vec4 uOrder;  // centre of the snack and direction of the pupils
uniform vec4 uShow;   // elapsed, edge feather, detail, gentle
const vec3 plum=vec3(.177,.028,.148);
const vec3 butter=vec3(1.,.98,.747);
const vec3 aqua=vec3(.053,.944,1.);
const vec3 iris=vec3(.454,.163,.964);

float edge(float d){
  return 1.-smoothstep(-uShow.y,uShow.y,d);
}
vec4 enamel(vec3 rgb,float alpha){
  return vec4(rgb*alpha,alpha);
}
vec4 over(vec4 front,vec4 back){
  return front+back*(1.-front.a);
}

// The two lips of the portal overtake one another. Rotate a pair of
// direction cosines instead of evaluating the angle near the singularity.
vec4 portal(vec2 p){
  float r=length(p);
  float shock=abs(uBeat.y);
  vec2 q=p/max(r,.054);
  float t=uShow.x*1.84-8.2*r-.23*uBeat.x-.36*uBeat.y;
  float f=dot(q,vec2(cos(t),sin(t)));
  float wave=2.*f*f-1.;
  float fold=.043*wave;
  float mid=.489+.026*shock+.031*uBeat.z;
  float d=r-mid;
  float innerFold=abs(d+fold);
  float outerFold=abs(d-fold);
  float back=edge(outerFold-.024);
  float front=edge(innerFold-.029);
  float rim=edge(min(outerFold-.041,innerFold-.044));
  float core=1.-smoothstep(.185,.51,r);
  float glow=1.-smoothstep(.05,.134,abs(d));
  vec3 bright=mix(aqua,vec3(1.,.721,.056),max(0.,uBeat.y));
  vec3 pigment=mix(vec3(.09,.018,.205),iris,glow);
  if(uShow.z>.7){
    float petal=2.*wave*wave-1.;
    float flare=1.-smoothstep(.0,.085,abs(d-.073*petal));
    pigment+=vec3(.316,.142,.51)*flare*(1.-rim);
    float lights=edge(abs(f)-.043)*edge(abs(d)-.066);
    back=max(back,lights);
  }
  pigment=mix(pigment,plum,rim*.92);
  pigment=mix(pigment,vec3(1.,.124,.561),back);
  pigment=mix(pigment,bright,front);
  pigment=mix(pigment,butter,edge(innerFold-.008)*.92);
  float fog=max(.77*core,.52*glow);
  return enamel(min(pigment,vec3(1.)),max(fog,rim));
}

// Split the painted equatorial band. The upper lip takes less of the load
// so the jaw drops and the elastic lower hemisphere visibly hangs below it.
vec4 shell(vec2 p,vec2 jaw,vec2 size){
  float a=jaw.x/size.x;
  float weight=max(0.,1.-a*a);
  float roll=uBeat.x*weight*(1.48-.48*weight);
  float skin=1.-smoothstep(size.y+.02,size.y+.29,abs(jaw.y));
  vec2 q=p;
  q.y-=(sign(jaw.y)*.133+.042)*roll*skin;
  float puff=uBelly.y+.39*abs(uBeat.y)+.17*uBelly.z;
  q.x-=p.x*puff*.197*(1.-smoothstep(.03,.226,abs(p.y)));
  vec2 source=uBox.xy+clamp(q+.5,vec2(.006),vec2(.994))*uBox.zw;
  vec4 face=texture(uPlanet,source);
  // Paint over the original brows before the eyelids pinch shut.
  vec2 eyes=vec2(abs(q.x+.089)-.093,q.y+.074);
  float repair=1.-smoothstep(.097,.138,length(eyes));
  vec3 lime=mix(vec3(.512,.759,.028),vec3(.831,1.,.034),.55-q.y);
  vec3 body=mix(face.rgb,lime*face.a,repair);
  vec2 cheek=vec2(abs(q.x+.09)-.146,(q.y-.04)*1.47);
  float heat=(1.-smoothstep(.019,.131,length(cheek)))*uBeat.w;
  body=mix(body,vec3(1.,.254,.292)*face.a,.66*heat);
  if(uShow.w>.5){
    float green=smoothstep(.012,.146,body.g-body.b)*smoothstep(-.04,.078,body.g-body.r);
    body=mix(body,vec3(.19,1.,.854)*body.g,green*.95);
  }
  return vec4(body,face.a);
}

// The top lids blink at different rates. For a bad catch both pupils shoot
// inwards. Gold puts a four-point reflection on the opposite side of each.
vec4 eyes(vec2 p){
  float kick=uBeat.y;
  float wide=max(uBeat.z,max(-kick,.0));
  float side=sign(p.x+.088);
  vec2 q=vec2(abs(p.x+.088)-.104,p.y+.064+.083*uBeat.x);
  float shut=max(0.,kick)*(.39+.26*side)+.51*uBelly.y;
  float height=.107+.023*wide-.079*shut;
  float y=q.y*.098/max(.024,height);
  float d=length(vec2(q.x,y));
  vec3 white=mix(vec3(1.,.976,.813),vec3(1.,.794,.652),smoothstep(.033,.097,d));
  vec2 pupil=vec2(q.x-uOrder.z*side+.035*wide,y-uOrder.w+.027*uBelly.y);
  float irisSize=.049-.016*wide;
  float radius=length(pupil);
  vec3 centre=mix(vec3(.111,.023,.142),iris,smoothstep(.012,.051,y));
  vec3 sclera=mix(white,centre,edge(radius-irisSize));
  vec2 spark=abs(pupil+vec2(.014,.014));
  float star=min(spark.x,spark.y)*1.15+max(spark.x,spark.y)*.43;
  float glint=edge(mix(length(spark),star,step(.82,kick))-.012);
  sclera=mix(sclera,butter,glint);
  vec4 eye=enamel(mix(plum,sclera,edge(d-.082)),edge(d-.102));
  // The outer ends droop as dinner fills the belly.
  float lean=mix(-.38,.42,uBelly.z)-.14*side;
  float arch=q.y+height+.013+.026*wide-q.x*(lean+2.3*q.x);
  float brow=edge(max(abs(arch)-.013,abs(q.x)-.084));
  return over(enamel(plum,brow),eye);
}

// A smaller whirlpool turns the other way in the throat. The two enamel
// incisors are fixed to the upper lip. The tongue rides the lower jaw.
vec4 swallow(vec2 jaw,vec2 size){
  vec2 q=jaw/size;
  float r=length(q);
  float edgeWidth=uShow.y/size.x;
  float phase=4.98*r+uShow.x*4.6;
  float spiral=dot(q,vec2(cos(phase),sin(phase)));
  float gleam=1.-smoothstep(.012,.252,abs(spiral));
  vec3 throat=mix(vec3(.108,.01,.136),vec3(.69,.026,.294),r);
  throat=mix(throat,iris,gleam*.69);
  vec2 buds=vec2(abs(q.x)-.17,(q.y-.96)*1.44);
  float tip=1.-smoothstep(.393,.47,length(buds));
  throat=mix(throat,vec3(1.,.369,.474),tip);
  vec2 front=vec2(abs(q.x)-.207,q.y+.894);
  vec2 shape=max(vec2(0.),abs(front)-vec2(.108,.263));
  float enamelEdge=length(shape)-.07;
  float incisor=1.-smoothstep(.0,.035+edgeWidth,enamelEdge);
  throat=mix(throat,butter,incisor*smoothstep(.11,.61,uBeat.x));
  float bevel=smoothstep(.82,.95,r);
  vec3 rim=mix(plum,vec3(1.,.843,.172),smoothstep(.71,.79,r)*(1.-bevel));
  vec3 color=mix(throat,rim,smoothstep(.70,.82,r));
  return enamel(color,1.-smoothstep(1.-edgeWidth,1.+edgeWidth,r));
}

// A bowed, tapering tether. The tip lands on the incoming actor's real
// centre. As the distance collapses it buckles, thickens and flicks back.
vec4 lick(vec2 p,vec2 tip){
  vec2 start=vec2(-.077,.215);
  vec2 rope=tip-start;
  float reach=max(length(rope),.022);
  vec2 axis=rope/reach;
  vec2 offset=p-start;
  float u=clamp(dot(offset,axis)/reach,0.,1.);
  float sag=4.*u*(1.-u);
  float s=.068+.021*sin(uShow.x*8.25);
  vec2 local=offset-rope*u-vec2(0.,sag*s*reach*2.);
  float swell=.025+.018*(1.-sag)+.016*u*u*u;
  float d=length(local)-swell;
  float coat=edge(d+.013);
  vec3 berry=mix(vec3(1.,.177,.369),vec3(.8,.31,1.),uShow.w);
  vec3 wax=mix(plum,berry,coat);
  wax=mix(wax,butter,.77*edge(abs(local.y+.013)-.005)*coat);
  return enamel(wax,edge(d)*uBelly.w);
}

void main(){
  vec2 space=(vUV-.5)*1.36;
  vec2 p=space*vec2(1.-uBelly.x,1.+uBelly.x);
  float open=uBeat.x;
  float x=p.x+.086;
  vec2 jaw=vec2(x,p.y-.167+.18*x+.61*x*x-.038*open);
  vec2 size=vec2(.115+.173*open,.023+.148*open);
  vec4 ink=shell(p,jaw,size);
  if(ink.a<1.)ink=over(ink,portal(space));
  if(abs(x)<.226 && abs(p.y+.11)<.249)ink=over(eyes(p),ink);
  if(abs(x)<size.x+.023 && abs(jaw.y)<size.y+.023)ink=over(swallow(jaw,size),ink);
  if(uBelly.w>.001 && space.y>-.225)ink=over(lick(space,uOrder.xy),ink);
  finalColor=ink*vColor;
}
`;

// Tangent to the outer radius of the glow, leaving the four transparent
// corners (~17% of a square) unshaded. Short indices support WebGL 1.
function rim() {
  const a = (Math.SQRT2 - 1) / 2;
  const b = 0.5;
  const positions = new Float32Array([
    b,
    a,
    a,
    b,
    -a,
    b,
    -b,
    a,
    -b,
    -a,
    -a,
    -b,
    a,
    -b,
    b,
    -a,
  ]);
  const geometry = new MeshGeometry({
    positions,
    uvs: positions.map((x) => x + b),
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array([
    0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7,
  ]);
  return geometry;
}

/** A local mouth, gravitational wake and hand-painted head in one pass. */
export function planet(art: Texture) {
  const gl = proceduralProgram(SCENE_MESH_VERTEX, ORBIT);
  const view = new Mesh({
    label: 'saturn',
    geometry: rim(),
    shader: new SceneShader({
      gl,
      resources: {
        uPlanet: art.source,
        orbit: {
          uBox: { value: atlasBox(art), type: 'vec4<f32>' },
          uBeat: { value: new Float32Array(4), type: 'vec4<f32>' },
          uBelly: { value: new Float32Array(4), type: 'vec4<f32>' },
          uOrder: { value: new Float32Array(4), type: 'vec4<f32>' },
          uShow: {
            value: new Float32Array([0, 0.01, 0.5, 0]),
            type: 'vec4<f32>',
          },
        },
      },
    }),
  });
  view.scale.set(1.36);
  return { view, detail: gl.preferredFragmentPrecision === 'highp' ? 1 : 0.55 };
}

type Target = { x: number; y: number; visible: boolean };
type Planet = ReturnType<typeof planet>;

function set(v: Float32Array, a: number, b: number, c: number, d: number) {
  v[0] = a;
  v[1] = b;
  v[2] = c;
  v[3] = d;
}

/** Follow the meal with both eyes and the end of the tongue. */
export function appetite(
  face: Planet,
  p: Supper,
  food: Target | undefined,
  size: number,
  gentle: boolean,
  density: number,
) {
  const shader = face.view.shader;
  if (!shader) return;
  const u = shader.resources.orbit.uniforms;
  const lick = p.gulp
    ? Math.max(p.hunger, smoothStep(0, 0.066, p.age))
    : p.hunger;
  const reach = food?.visible
    ? smoothStep(0.12, 0.78, lick) * smoothStep(0.87, 0.19, p.pull)
    : 0;
  const x = food?.x ?? 0;
  const y = food?.y ?? 0.34;
  const look = Math.atan2(y + 0.085, x + 0.086);
  const blush = Math.max(p.belch, p.shorts, p.strain, Math.abs(p.kick));
  const detail = Math.min(face.detail, density);
  set(u.uBeat, p.open, p.kick, p.belch, blush);
  set(u.uBelly, p.squash, p.strain, p.fill, reach);
  set(u.uOrder, x, y, 0.049 * Math.cos(look), 0.036 * Math.sin(look));
  set(
    u.uShow,
    (p.clock - 8) * p.motion,
    Math.min(0.019, 0.78 / size),
    detail,
    Number(gentle),
  );
}
