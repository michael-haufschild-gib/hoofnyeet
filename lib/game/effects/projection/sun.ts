import { Mesh } from 'pixi.js';
import { FIRE_HASH, FIRE_NOISE } from '../shaders/fire-noise';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';

const CORONA = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uSpot;
uniform float uConvection;
${FIRE_NOISE}

// Roll the surface over the limb. Follow the same field past the limb
// along radial lines so the prominences move with their points of origin.
vec3 photosphere(vec2 p,float time,float radius){
 float z=sqrt(max(0.,1.-radius*radius));
 vec2 n=p/(.684+.316*z);
 vec2 flow=vec2(.51*time,.27*sin(time+n.y*5.));
 vec2 q=5.782*n+flow;
 float eddy=noise(q+.32*time);
 float ash=noise(q*.57-vec2(1.1*time,.18));
 vec2 warp=vec2(eddy,ash)*1.8;
 float f=uConvection>.7?fbm(1.21*q+warp):noise(q+warp);
 float flake=uConvection>.92?noise(6.6*q-.52*time+warp*3.):.52;
 float cell=.56*f+.18*eddy+.17*flake+.155*ash;
 float soot=smoothstep(.739,.88,.4*f+.61*ash)*smoothstep(.17,.48,z);
 vec3 orange=vec3(1.,.132,.008);
 vec3 red=vec3(.51,.031,.006);
 vec3 gold=vec3(1.,.802,.018);
 vec3 star=mix(orange,gold,smoothstep(.21,.67,cell));
 star=mix(star,vec3(1.,1.,.72),smoothstep(.625,.85,cell));
 star=mix(star,red,.85*soot);
 return star+vec3(.062,.58,.36)*pow(1.-z,2.);
}

float prominence(vec2 p,vec2 source,float t,float size){
 vec2 arc=p-source;
 float curve=size+.075*sin(t*2.61);
 float dist=abs(length(arc)-curve+.047*cos(18.*arc.x+t*4.));
 return 1.-smoothstep(.016,.074,dist);
}

void main(){
 vec2 p=(vUV-.5)*3.84;
 float radius=length(p);
 if(radius>1.9)discard;
 float t=uSpot.x;
 float swell=uSpot.y;
 float limb=radius-1.;
 vec3 rgb;
 float a=1.;
 if(limb<-.016){
   rgb=photosphere(p,t,radius);
 }else{
   vec2 n=p/max(radius,.1);
   float outward=limb*3.35-t*2.14;
   vec2 turbulence=n*(4.7+limb*.83)+vec2(.176*t,outward);
   float roots=noise(turbulence);
   float flame=uConvection>.71?fbm(4.*n+vec2(roots*.8,outward)):roots;
   float jet=noise(n*19.+t*.46);
   float depth=limb-.72*flame*flame-.064*roots-.064*jet-swell*.32;
   float fire=1.-smoothstep(-.098,.071,depth);
   float glint=1.-smoothstep(-.25,-.05,depth);
   float glow=1.-smoothstep(-.21,.894,limb);
   vec2 turn=p*mat2(uSpot.z,uSpot.w,-uSpot.w,uSpot.z);
   float loops=prominence(turn,vec2(.91,-.33),t,.46)+prominence(turn,vec2(-.93,-.37),t+1.8,.28);
   loops=min(1.,loops)*(.43+.73*jet)*smoothstep(.0,.077,limb);
   float fringe=1.-smoothstep(-.005,.052,limb);
   a=clamp(max(fire,.63*glow)+loops+fringe,.0,1.);
   a*=1.-smoothstep(.621,.899,limb);
   rgb=vec3(1.,.044,.008)+vec3(0.,.351,.016)*fire+vec3(0.,.5,.07)*glint;
   rgb+=vec3(0.,.49,.23)*loops+vec3(0.,.43,.67)*fringe;
 }
 finalColor=vec4(min(vec3(1.),rgb)*a,a)*vColor;
}
`;

/** Local square for star surface and flares. Only booked during breakfast. */
export function sun() {
  return new Mesh({
    label: 'breakfast-thermonuclear',
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, CORONA, FIRE_HASH),
      resources: {
        star: {
          uSpot: { value: new Float32Array([0, 0, 1, 0]), type: 'vec4<f32>' },
          uConvection: { value: 1, type: 'f32' },
        },
      },
    }),
  });
}
