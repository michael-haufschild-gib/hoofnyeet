import { STAVE } from './atmosphere-motion';

/**
 * Local inks for the touring casts. The vertex shader cuts each region to
 * size. Coordinates here run from -1 to 1. All colours are premultiplied
 * before the mesh is blended over the painted background.
 */
export function atmosphereLight(inks: string, stave = '') {
  return `
in vec2 vUV;
in vec4 vColor;
in vec4 vCard;
in float vHeight;
out vec4 finalColor;
uniform mediump float uWorld;
uniform float uAspect;

${stave}

vec4 paint(vec3 rgb,float a){
  return vec4(rgb*a,a);
}
float contour(float d){
  return 1.-smoothstep(-vCard.w,vCard.w,d);
}
float stroke(float d,float halfWidth){
  return contour(abs(d)-halfWidth);
}
float glint(vec2 p){
  vec2 q=abs(p);
  float reach=max(q.x,q.y);
  float narrow=min(q.x,q.y);
  float tip=stroke(narrow,.057)*(1.-smoothstep(.04,.89,reach));
  return max(tip,contour(q.x+q.y-.345));
}

${inks}
void main(){
  float fade=1.-smoothstep(.89,1.,vHeight);
  finalColor=tourLight(vUV)*vColor*fade;
}
`;
}

/** Premultiplied local light for Reef, Feast, Jurassic, Opera, Gut and Clock. */
export const ATMOSPHERE_LIGHT = atmosphereLight(
  `
// The brightest places in the water are the folds where waves meet.
// Independent bends break up the square grid without multiple noise taps.
vec4 caustic(vec2 p,float beat){
  vec2 uv=p*vec2(10.*uAspect,4.8);
  vec2 bend=sin(.78*uv.yx+vec2(beat,-beat));
  vec2 wave=sin(uv+1.5*bend+vec2(-beat,beat));
  float fold=abs(wave.x+.89*wave.y+.18);
  float crest=1.-smoothstep(.01,.15,fold);
  float glow=1.-smoothstep(.02,.48,fold);
  return paint(mix(vec3(.09,.98,.9),vec3(.91,1.,.83),crest),
               .079*glow+.195*crest);
}

vec4 aroma(vec2 p,float beat){
  float rise=.5-.5*p.y;
  float strand=p.x-(.14+.36*rise)*sin(5.2*p.y+beat);
  float ribbon=stroke(strand,.033+.067*rise);
  float curl=stroke(strand+.215*sin(3.8*p.y-beat),.021);
  float warmth=1.-smoothstep(.06,.38,abs(strand));
  return paint(vec3(1.,.965,.73),.215*ribbon+.12*curl+.1*warmth);
}

vec4 score(vec2 p,float beat){
  float d=p.y-stave(p.x,beat);
  float rule=.133*(fract(d/.133+.5)-.5);
  float marks=stroke(rule,.009)*(1.-smoothstep(.28,.301,abs(d)));
  return paint(vec3(1.,.724,.46),.174*marks);
}

vec4 braid(vec2 p,float beat){
  float wave=abs(.54*sin(p.y*5.+beat));
  float seam=stroke(abs(p.x)-wave,.043);
  float ladder=stroke(sin(p.y*24.),.202)*contour(abs(p.x)-wave);
  float tint=.5+.5*sin(beat+p.y*3.);
  return paint(mix(vec3(.31,.93,.69),vec3(1.,.989,.447),tint),
               .21*seam+.107*ladder);
}

vec4 meteor(vec2 p,float glow){
  vec2 q=vec2((p.x-.76)*4.67,p.y);
  float travel=smoothstep(-.98,.78,p.x);
  float tail=stroke(p.y,.057*travel)*step(p.x,.76)*travel;
  float star=glint(q);
  return paint(vec3(.69,.934,1.),max(.46*tail,(.55+.21*glow)*star));
}

vec4 beams(vec2 p){
  float i=vCard.x, beat=vCard.z;
  float fall=1.-smoothstep(.41,1.,abs(p.y));
  if(uWorld<6.5 && i<.5)return caustic(p,beat)*fall;
  if(uWorld>6.5 && uWorld<7.5)return aroma(p,beat)*fall;
  if(uWorld>10.5)return meteor(p,beat);
  if(uWorld>9.5)return braid(p,beat)*fall;
  if(uWorld>8.5 && i<.5)return score(p,beat);
  float fan=uWorld>8.5?.55-.29*p.y:.41+.17*p.y;
  float span=abs(p.x);
  float cone=1.-smoothstep(.0,fan,span);
  float hair=1.-smoothstep(.012,.087,abs(span-fan*.61));
  vec3 color=uWorld<6.5?vec3(.51,.982,1.):vec3(1.,.908,.312);
  float a=.143*cone+.085*hair;
  if(uWorld>8.5){
    color=i<1.5?vec3(.42,.65,1.):vec3(1.,.244,.517);
    a=.253*cone+.089*hair;
  }
  return paint(color,a*fall);
}

vec4 bubbles(vec2 p){
  vec2 q=p+vec2(.12,.178);
  float r=length(q);
  float rim=stroke(r-.55,.04);
  float gleam=contour(length(q+vec2(.203,.258))-.109);
  float air=contour(r-.53);
  float child=stroke(length(p-vec2(.37,.55))-.174,.037);
  vec3 pearl=mix(vec3(.47,.944,1.),vec3(.98,.743,1.),smoothstep(.1,.51,q.y));
  return paint(mix(pearl,vec3(1.),gleam),max(.63*gleam,.42*rim+.346*child+.057*air));
}

vec4 glass(vec2 p){
  float lip=max(length(vec2(p.x,.9*(p.y+.483)))-.482,-p.y-.758);
  float edge=stroke(lip,.038);
  float stem=contour(max(abs(p.x)-.047-.24*(p.y-.34)*(p.y-.34),abs(p.y-.343)-.33));
  float base=contour(length(vec2(p.x,3.83*(p.y-.685)))-.349);
  float surface=p.y+p.x*vCard.z*.78+.485;
  float wine=contour(lip)*smoothstep(-.045,.02,surface);
  float froth=contour(lip)*stroke(surface,.035);
  float gold=max(edge,max(stem,base));
  float clink=smoothstep(.18,.35,abs(vCard.z));
  vec2 point=vec2(.416*sign(vCard.z),-.724);
  float spark=glint((p-point)*(5.9-2.48*clink));
  float streak=stroke(lip+.11,.028)*step(p.x,-.21)*step(-.59,p.y);
  float white=max(spark,max(froth,streak));
  vec3 gild=mix(vec3(1.,.83,.22),vec3(1.,1.,.824),max(white,stem));
  vec3 red=mix(vec3(.86,.009,.323),vec3(.271,.015,.143),smoothstep(-.52,.039,p.y));
  return paint(mix(red,gild,max(gold,white)),
               max((.57+.31*clink)*white,max(.72*gold,.665*wine)));
}

// Both wings share a moving wrist. The membrane trails the elbow but
// the beak and the pointed crest stay rigid on the glide.
vec4 glider(vec2 p){
  float x=abs(p.x+.026);
  float bend=min(1.,x/.392);
  float tip=max(0.,x-.392);
  float shoulder=-.405*bend*(2.-bend)+tip*tip*.702+vCard.z*x*.64;
  float chord=(.497-.193*bend)*(1.-x*x);
  float wing=max(max(shoulder-p.y,p.y-shoulder-chord),x-.957);
  float breast=length(vec2(p.x,.317*(p.y-.014)))-.153;
  float skull=length(vec2(p.x-.059,.57*(p.y+.422)))-.137;
  float crest=max(abs(p.y+.46-.725*p.x)-(.143+.39*p.x),abs(p.x+.144)-.176);
  float bill=max(abs(p.y+.453-.29*p.x)-(.171-.274*p.x),abs(p.x-.338)-.22);
  float body=min(breast,min(skull,crest));
  float d=min(wing,min(body,bill));
  float membrane=contour(wing+.046)*smoothstep(.043,.227,p.y-shoulder);
  float lit=max(.48*membrane,.97*contour(bill))*(1.-contour(body));
  float eye=contour(length(vec2(p.x-.083,.57*(p.y+.449)))-.048);
  vec3 skin=mix(vec3(.16,.04,.158),vec3(1.,.471,.08),lit);
  return paint(mix(skin,vec3(1.,.93,.211),eye),(.651+.155*eye)*contour(d));
}

vec4 quaver(vec2 p){
  vec2 q=p+vec2(.17,-.46);
  float radius=length(vec2(.87*q.x,1.48*q.y+.32*q.x));
  float head=contour(radius-.349);
  float shortNote=step(-1.5,vCard.z);
  float stem=contour(max(abs(p.x-.164)-.069,abs(p.y+.106)-.54));
  float tip=p.x-.14;
  float flag=contour(max(max(-tip,tip-.503),
                   abs(p.y+.557-.775*tip*tip)-(.156-.14*tip)));
  // A hollow minim punctuates the row of bouncing quavers.
  float note=max(head,max(shortNote*flag,stem));
  note*=1.-(1.-shortNote)*contour(radius-.162);
  vec3 ink=mix(vec3(1.,.55,.039),vec3(1.,1.,.724),.5-.47*p.y);
  return paint(ink,.734*note);
}

// A soft bridge pinches off into two separate membranes, each with
// its own glossy nucleus. The earlier pose flows back on the next beat.
vec4 twins(vec2 p){
  float split=vCard.z;
  float sep=.442*split;
  float radius=.505-.187*split;
  vec2 q=vec2(abs(p.x)-sep,p.y);
  float neck=max(0.,1.-abs(p.x)*5.);
  float d=length(q)-radius-.053*neck*neck;
  float rim=stroke(d,.048);
  float eye=contour(length(q+vec2(.024,.05))-.182);
  float core=contour(length(q+vec2(.06,.03))-.111);
  float shine=stroke(length(q+vec2(.097,.175))-.123,.032)*step(q.y,-.173);
  float tint=.67*rim+.245*contour(d);
  vec3 pigment=mix(vec3(.24,.83,.13),vec3(.88,.99,.3),rim);
  pigment=mix(pigment,vec3(.974,1.,.855),eye);
  pigment=mix(pigment,vec3(.38,.021,.267),core);
  return paint(mix(pigment,vec3(1.),shine),
               max(.625*shine,max(.68*eye,.71*tint)));
}

// cos(12a) from the horizontal component of a unit radius. This avoids
// inverse trigonometry and produces exactly twelve teeth and six spokes.
vec4 wheel(vec2 p){
  float radius=length(p);
  float x=p.x/max(.011,radius);
  float c3=x*(4.*x*x-3.);
  float c6=2.*c3*c3-1.;
  float aa=min(.42,.053+4.5*vCard.w);
  float tooth=smoothstep(.5-aa,.5+aa,c6*c6);
  float rim=contour(max(radius-.714-.18*tooth,.563-radius));
  float spoke=smoothstep(.84-aa,.84+aa,c6)*contour(radius-.585);
  float hub=stroke(radius-.142,.063);
  float shape=max(rim,max(spoke,hub));
  float edge=stroke(radius-.667,.021);
  vec3 brass=vCard.z<0.?vec3(1.,.719,.145):vec3(.411,.952,1.);
  return paint(mix(brass,vec3(1.,.991,.8),edge),.496*shape);
}

vec4 motes(vec2 p){
  vec3 gold=vec3(1.,.867,.362);
  if(uWorld<6.5)return paint(vec3(.693,.992,1.),.63*contour(length(p)-.49));
  if(uWorld>7.5 && uWorld<8.5){
    float ash=contour(abs(p.y)*.91+abs(p.x)-.642);
    return paint(mix(vec3(1.,.264,.011),gold,vCard.z),.743*ash);
  }
  vec3 tint=uWorld>10.5?vec3(.662,.901,1.):gold;
  return paint(tint,.74*glint(p));
}

vec4 tourLight(vec2 p){
  if(vCard.x<2.5)return beams(p);
  if(vCard.x>16.5)return motes(p);
  if(uWorld<6.5)return bubbles(p);
  if(uWorld<7.5)return glass(p);
  if(uWorld<8.5)return glider(p);
  if(uWorld<9.5)return quaver(p);
  if(uWorld<10.5)return twins(p);
  return wheel(p);
}

`,
  STAVE,
);
