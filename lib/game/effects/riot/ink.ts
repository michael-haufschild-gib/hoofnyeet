import { foam } from './inks/foam';
import { vitals } from './inks/vitals';
import { ligament } from './inks/ligament';
import { filament } from './inks/filament';
import { marquee } from './inks/marquee';
import { plasma } from './inks/plasma';
import { sauce } from './inks/sauce';
import { retina } from './inks/retina';
import { helix } from './inks/helix';
import { transit } from './inks/transit';
// No scene texture. Each fragment stage only paints the moving patch
// belonging to a prop. UVs and clocks stay small for mediump phones.
const common = `
in vec2 vUV;
in vec4 vColor;
uniform vec4 uClock;
uniform vec4 uPalette;
out vec4 finalColor;

#define progress uClock.x
#define seconds uClock.y
#define kind uClock.z
#define salt uClock.w
#define edge uPalette.x
#define mild uPalette.y
#define pulse uPalette.z

const vec3 raisin = vec3(.161,.014,.115);
const vec3 honey = vec3(1.,.729,.087);
const vec3 milk = vec3(1.,.995,.838);
const vec3 scarlet = vec3(1.,.019,.184);
const vec3 pool = vec3(.056,.91,.977);

vec2 spin(vec2 v, float t) {
  float c=cos(t),s=sin(t);
  return mat2(c,s,-s,c)*v;
}
float fillInk(float d) { return 1.-smoothstep(-edge,edge,d); }
float rim(float d,float width) {return fillInk(abs(d)-width);}
vec4 printInk(vec3 c,float a) {return vec4(c*a,a)*vColor;}
`;

// A continuous jet with a neck that pinches into free-falling drops.
// Unioned with rounded joins so the highlights ride the surface together.
const syrup = `
float join(float a,float b) {
  float t=max(0.,.16-abs(a-b));
  return min(a,b)-t*t*1.5625;
}
float spray(vec2 p) {
  float f=2.;
  for(int i=0;i<9;i++) {
    float n=float(i);
    float born=.071*n+fract(salt+n*.731)*.062;
    float t=(progress-born)*1.87;
    float u=clamp(t,0.,1.);
    float skew=sin(n*7.34+salt);
    float altitude=1.85+.94*fract(n*.361+salt);
    vec2 ball=vec2((.77*skew+.12)*u,u*(3.1*u-altitude)+.31);
    vec2 delta = p-ball;
    float squash=1.+1.2*max(0.,.42-u);
    delta *= vec2(squash,1./squash);
    float size=(.091+.068*fract(n*.714+salt))*smoothstep(0.,.054,t)*(1.-smoothstep(.68,.94,t));
    if(size > .001) f=join(f,length(delta)-size);
  }
  return f;
}
void main(){
  vec2 p = 2.*vUV-1.;
  float d=spray(p);
  float trim=rim(d+.036,.014);
  vec3 fluid=mix(scarlet,pool,mild);
  vec3 shadow=mix(vec3(.61,.012,.116),vec3(.06,.341,.886),mild);
  if(kind>.5){
    fluid=kind<1.5?vec3(1.,.872,.781):pool;
    shadow=kind<1.5?vec3(.951,.304,.427):vec3(.14,.395,.893);
  }
  float light=clamp(.35-.54*p.x-.43*p.y,0.,1.);
  vec3 c=mix(shadow,fluid,smoothstep(-.026,.031,-d-.007+light*.022));
  c=mix(c,milk,trim*smoothstep(.23,.63,light+.28*sin(27.*p.y)));
  c=mix(raisin,c,fillInk(d));
  float boundary=1.-smoothstep(.84,.99,max(abs(p.x),abs(p.y)));
  finalColor=printInk(c,fillInk(d-.018)*boundary);
}`;

// The disc passes behind the upper hemisphere and in front of the lower.
// A second image of the far edge skims the top of the dark centre.
const orbit = `
void main(){
  vec2 p=spin((2.*vUV-1.),-.22);
  float r=length(p);
  p.y+=.028*sin(8.*p.x+6.*seconds)*(1.-progress);
  float core=.318+.02*sin(seconds*10.);
  float lip=rim(r-core,.022);
  float ring=rim(r-.398,.019);
  float shadow=fillInk(r-core);
  float halo=1.-smoothstep(.332,.88,r);
  float pull=1.-smoothstep(.31,.71,r);
  vec2 path=vec2(p.x, (p.y+.19*pull)*3.63);
  float range=length(path);
  float swirl=atan(path.y,path.x+.0001)+6.*seconds+2.1*range;
  float stream=range+.025*sin(3.*swirl)+.031*sin(5.*swirl+11.*range);
  float line=sin(52.*stream-9.*swirl);
  float band=smoothstep(.235,.341,stream)*(1.-smoothstep(.703,.959,stream));
  float striation=clamp(.58+.41*line+.32*sin(swirl),0.,1.);
  float dust=band*(.59+.41*striation)*mix(1.-shadow,1.,smoothstep(.004,.071,p.y));
  vec3 indigo=vec3(.19,.037,.376);
  vec3 plasma=mix(vec3(1.,.067,.525),honey,striation);
  vec3 color=mix(indigo,vec3(.022,.004,.038),shadow);
  color+=ring*vec3(.824,.212,.926);
  color=mix(color,plasma,dust);
  color=mix(color,milk,clamp(lip+.68*dust*pow(striation,5.),0.,1.));
  float opacity=max(max(shadow,lip),max(.76*ring,.85*halo));
  finalColor=printInk(color,max(opacity,dust));
}`;

const fire = `
void main(){
  vec2 p=2.*vUV-1.;
  float w=seconds*8.+salt*5.;
  float rise=1.-vUV.y;
  p.x+=.16*rise*sin(w*1.24+5.*p.y);
  p.y-=.322;
  float scroll=7.*p.y+w;
  float smoke=.057*sin(9.*p.x+scroll)+.069*sin(16.*p.x-1.55*scroll);
  float edge1=length(vec2(p.x*(1.+rise*1.43),p.y*.68));
  float d=edge1+.3*p.y+.41*p.y*p.y+smoke-.51;
  float boundary=1.-smoothstep(.82,.99,max(abs(p.x),abs(2.*vUV.y-1.)));
  vec3 color=mix(vec3(.93,.044,.121),vec3(1.,.52,.03),fillInk(d+.12));
  color=mix(color,honey,fillInk(d+.19-.08*sin(7.*p.x+w)));
  color=mix(color,milk,fillInk(d+.353));
  color=mix(raisin,color,fillInk(d));
  finalColor=printInk(color,boundary*fillInk(d-.031));
}`;

const music = `
void main(){
  vec2 p=2.*vUV-1.;
  float r=length(p);
  float a=atan(p.y,p.x+.0001);
  float spoke=sin(19.*a+seconds*4.);
  float wave=fract(3.8*r-seconds*3.3+.049*spoke);
  float ring=rim(wave-.48,.074+.071*pulse);
  float falloff=(1.-smoothstep(.64,.989,r))*smoothstep(.019,.23,r);
  float shine=pow(max(0.,spoke),4.);
  vec3 tint=mix(pool,vec3(1.,.111,.624),.5+.5*sin(a*3.+seconds*2.));
  float alpha;
  if(kind<.5) {
    float beam=smoothstep(.31,.74,p.x/(r+.01));
    float zig=rim((p.y+.19*sin(18.*p.x-seconds*24.)*pulse),.019);
    alpha=max((.15+.77*ring)*beam,zig*step(.0,p.x));
    tint=mix(mix(tint,honey,.49),milk,max(zig,.65*ring));
  } else {
    alpha=.6*shine+.34*ring;
    tint=mix(tint,honey,pow(max(.0,cos(a*7.+seconds*4.)),7.));
  }
  finalColor=printInk(tint,falloff*alpha);
}`;

/** Premultiplied fragment programs, each confined to a local quad. */
export const PRINTS = {
  syrup: common + syrup,
  orbit: common + orbit,
  fire: common + fire,
  music: common + music,
  transit: common + transit,
  helix: common + helix,
  retina: common + retina,
  sauce: common + sauce,
  plasma: common + plasma,
  marquee: common + marquee,
  filament: common + filament,
  ligament: common + ligament,
  vitals: common + vitals,
  foam: common + foam,
};
/** A local print effect, selected before rendering the patch. */
export type Ink = keyof typeof PRINTS;
