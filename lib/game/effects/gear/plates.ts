// The six landing powers share one local quad and a clock. Each course
// needs just its own fragment program. No stage readback, UV outside the
// lens or frame-to-frame noise. All edges are in logical display pixels.
// `encore` counts the performances of a crash, so no two in a row match.
const ink = `
in vec2 vUV;
in vec4 vColor;
uniform vec4 uAct;
uniform vec4 uPaper;
out vec4 finalColor;

#define beat uAct.x
#define swing uAct.y
#define power uAct.z
#define clockTime uAct.w
#define mint uPaper.x
#define px uPaper.y
#define detail uPaper.z
#define encore uPaper.w
#define take mod(encore,4.)

const vec3 plum = vec3(.174,.026,.145);
const vec3 cream = vec3(1.,.958,.772);
const vec3 gold = vec3(1.,.681,.043);
const vec3 scarlet = vec3(.998,.037,.159);

float flatInk(float d) {
  return 1.-smoothstep(-px,px,d);
}
float rounded(vec2 v,vec2 halfSize,float r){
  vec2 d=abs(v)-halfSize+r;
  return min(0.,max(d.x,d.y))+length(max(d,0.))-r;
}
float gleam(float x, float size) {
  return 1.-smoothstep(size-px,size+px,abs(x));
}
vec2 turn(vec2 v,float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c)*v;
}
vec4 over(vec3 color,float alpha) {
  return vec4(color*alpha,alpha)*vColor;
}
float chosen(float n) {
  return 1.-step(.5,abs(take-n));
}
float scrap(vec2 cell) {
  return fract(52.98*fract(dot(cell,vec2(.0671,.0583))));
}
vec3 jelly() {
  return mix(scarlet,vec3(.04,.914,.805),mint);
}
`;

// Two curved enamel plates with individual crowns, a gold filling and
// a wet rim. Their opening is the negative space around the followed body.
const bite = `
void main(){
  vec2 q=(vUV-.5)*vec2(3.3,2.44);
  float x=q.x;
  float y=abs(q.y);
  float upper=step(q.y,0.);
  float tooth=5.19*x+.45*upper;
  float arch=.138*x*x;
  float mouth=.46-.19*swing+.08*sin(beat*4.);
  float band=y+arch-mouth;
  float slot=floor(tooth+.5);
  float crown=mod(abs(slot)+upper,3.)*.017;
  // Pearly, unbrushed, a vampire's and a rapper's.
  float fang=chosen(2.)*(1.-step(.1,abs(abs(slot)-2.)));

  vec2 jaw=vec2((fract(tooth+.5)-.5)*.193,band-.14+crown);
  float gap=chosen(1.)*step(.68,scrap(vec2(slot+7.,upper)));
  jaw.y+=.085*fang;
  jaw.x*=1.+fang*max(0.,.5-4.6*jaw.y);
  float enamel=rounded(jaw,vec2(.097,.173-crown+.085*fang),.059)+gap;
  float bed=length(vec2(x*.765,(band-.34)*3.42))-.98;
  float lip=rounded(vec2(x,band-.404),vec2(1.383,.241),.226);
  float margin=min(lip,bed);
  vec3 flesh=jelly();
  vec3 fill=mix(flesh*.56,flesh,smoothstep(.29,.48,band));
  fill=mix(fill,cream,.76*gleam(band-.52,.023)*step(.24,fract(.9*x+.68)));
  vec3 paint=mix(plum,fill,flatInk(margin+.042));
  float plate=max(enamel,abs(x)-1.236);
  float metal=max(chosen(3.),1.-step(.1,abs(slot+2.+upper)));
  vec3 bone=mix(vec3(.996,.972,.843),vec3(.78,.74,.27),chosen(1.)*(.55+.45*scrap(vec2(slot+3.,2.))));
  vec3 pearl=mix(bone,gold,metal);
  pearl*=.65+.35*flatInk(jaw.y-.062);
  pearl=mix(pearl,vec3(1.),.88*flatInk(length((jaw+vec2(.027,.039))*vec2(1.4,.55))-.035));
  pearl=mix(plum,pearl,flatInk(plate+.011));
  paint=mix(paint,pearl,flatInk(plate-.008));
  float body=flatInk(min(plate-.01,margin));
  float thread=gleam(x+.72+.049*sin(q.y*5.+beat*7.),.013);
  float slobber=(1.-body)*thread*flatInk(y-mouth+.04);
  paint=mix(paint,vec3(.63,.957,1.),slobber);
  finalColor=over(paint,max(body,slobber*.78));
}`;

// A sheet tears out of its perforations behind the travelling beam. The
// dot screen is spatial, so a paused frame retains its registration marks.
const xerox = `
void main(){
  vec2 q=(vUV-.5)*2.;
  float line=mix(-1.,1.2,smoothstep(0.,.81,beat));
  float gap=abs(q.y-line);
  vec2 paper=turn(q,.08*sin(beat*4.));
  paper.x+=.042*paper.y*paper.y;
  float holes=length(vec2(abs(paper.x)-.73,(fract(6.*paper.y)-.5)/6.))-.031;
  float tear=.93-abs(paper.y)-abs(fract(paper.x*17.)-.5)*.087;
  float edge=max(abs(paper.x)-.803,max(-holes,-tear));
  float live=smoothstep(-.04,.02,paper.y-line);
  vec2 v=turn(paper,.38)*vec2(21.,17.);
  float dotInk=1.-smoothstep(.14,.24,length(fract(v)-.5));
  vec3 spent=mix(vec3(.92,.066,.421),vec3(.36,.15,.86),chosen(1.));
  spent=mix(mix(spent,vec3(.97,.36,.02),chosen(2.)),vec3(.12,.55,.18),chosen(3.));
  vec3 toner=mix(spent,vec3(.04,.619,.713),live);
  vec3 pulp=mix(cream,vec3(.713,.933,1.),live);
  vec3 col=mix(pulp,toner,.32*dotInk);
  float angle=abs(atan(q.y,abs(q.x)+.001));
  float printMark=abs(fract(angle*5.1)-.5);
  float slash=step(printMark,.14)*smoothstep(.36,.54,length(paper));
  col=mix(col,toner,.7*slash);
  col=mix(plum,col,flatInk(edge+.017));
  float beam=flatInk(gap-.024)*flatInk(abs(q.x)-.91);
  col+=vec3(.25,.91,.99)*.76*exp2(-14.*gap);
  col=mix(col,vec3(.95,1.,.979),beam);
  finalColor=over(col,max(.92*flatInk(edge),beam));
}`;

// Deep perspective plumbing. Two layers of reflected caustics sorted
// by radius make a column of water turn in on itself in a tiny area.
const drain = `
void main(){
  vec2 q=(vUV-.5)*2.;
  q.y+=.038*sin(q.x*8.+beat*4.);
  float r=length(q);
  float a=atan(q.y,q.x+.0001);
  float water=3.*a+13.*r-8.*beat;
  float line=r+.035*sin(water)+.026*cos(11.*a+beat*5.);
  float edge=line-.88;
  float swirl=sin(water)+.6*cos(a*7.+r*21.-beat*10.);
  float foam=smoothstep(.91,1.2,swirl);
  // Clean, borscht, frog pond and yesterday's curry.
  vec3 deep=mix(vec3(.021,.108,.42),vec3(.25,.01,.07),chosen(1.));
  deep=mix(mix(deep,vec3(.04,.2,.07),chosen(2.)),vec3(.3,.12,.01),chosen(3.));
  vec3 crest=mix(vec3(.038,.785,.965),vec3(.98,.1,.2),chosen(1.));
  crest=mix(mix(crest,vec3(.5,.93,.12),chosen(2.)),vec3(.98,.66,.08),chosen(3.));
  vec3 sea=mix(deep,crest,clamp(r+swirl*.21,0.,1.));
  float turnLine=abs(fract(water*.15915+.38)-.5);
  sea+=vec3(.32,.43,.39)*smoothstep(.43,.49,turnLine);
  float curl=smoothstep(.56,.91,cos(8.*a+22.*r+beat*6.));
  sea=mix(sea,vec3(.898,.995,1.),max(foam*.9,.31*curl));
  float lip=gleam(line-.788,.043);
  vec3 porcelain=mix(vec3(.333,.537,.775),cream,smoothstep(-.2,.4,-q.y));
  vec3 color=mix(sea,porcelain,lip);
  color=mix(plum,color,flatInk(edge+.019));
  float alpha=flatInk(edge)*(.69+.28*smoothstep(.45,.82,r));
  finalColor=over(color,alpha);
}`;

// Spin a floor of mirrored tiles in polar perspective. Light travels
// around the circle instead of alternating the whole stage on and off.
const disco = `
void main(){
  vec2 q=(vUV-.5)*2.;
  float r=length(q);
  vec2 v=turn(q,.22*beat+.27*power);
  v.y*=1.5;
  float z=.41+abs(v.y);
  vec2 floorUv=vec2(9.*v.x/z,7.3/z-beat*1.4);
  vec2 block=floor(floorUv);
  vec2 tile=abs(fract(floorUv)-.5);
  float party=mod(encore,3.);
  tile=mix(tile,vec2(length(tile)),step(.5,party)*step(party,1.5));
  tile=mix(tile,vec2((tile.x+tile.y)*.72),step(1.5,party));
  float hue=dot(block,vec2(.55,1.1))+clockTime*1.21+encore*1.7;
  vec3 filterColor=.554+.442*cos(hue+vec3(.68,4.42,2.6));
  float beam=max(0.,cos(atan(q.x,q.y+.0001)*8.+beat*3.));
  float bevel=1.-smoothstep(.384,.462,max(tile.x,tile.y));
  vec3 paving=mix(plum,filterColor,bevel);
  paving+=vec3(.21,.22,.25)*pow(beam,8.);
  paving+=.15*smoothstep(.2,.47,tile.y)*bevel;
  float ring=gleam(r-.79,.012);
  paving=mix(paving,cream,ring);
  float cloud=1.-smoothstep(.73,.97,r);
  finalColor=over(paving,cloud*(.72+.23*bevel));
}`;

// A wet tongue lassos the glass. The loop tightens as the prince
// leaves the stage and the chord through its mouth comes under tension.
const courtship = `
void main(){
  vec2 q=(vUV-.5)*vec2(3.22,2.29);
  float r=length(q);
  float a=atan(q.y,q.x+.0001);
  float radius=.59-.16*swing;
  float knots=3.+mod(encore,3.);
  float ring=r-radius-.074*sin(a*knots+5.*beat);
  float coil=abs(ring)-.112+.013*sin(a*9.+5.*beat);
  vec2 path=q-vec2(0.,.22);
  path.y-=.29*cos(2.8*q.x+beat*1.65)*(.95-.65*swing);
  float bar=rounded(path-vec2(.696,0.),vec2(.746,.121),.12);
  vec2 tip=(q-vec2(-.627,.41))*vec2(.79,1.);
  float end=length(tip)-.172;
  float tongue=min(min(coil,bar),end);
  float round=smoothstep(.024,.88,-tongue*6.2);
  vec3 flesh=mix(vec3(.68,.018,.214),vec3(1.,.227,.528),round);
  flesh=mix(flesh,mix(vec3(.22,.05,.5),vec3(.62,.38,1.),round),chosen(1.));
  flesh=mix(flesh,mix(vec3(.05,.33,.1),vec3(.6,.93,.2),round),chosen(3.));
  float wet=gleam(tongue+.055,.012)*smoothstep(-.23,.7,cos(a*6.+1.1));
  flesh=mix(flesh,cream,wet*.93);
  vec3 color=mix(plum,flesh,flatInk(tongue+.021));
  float heartAngle=5.*a+1.6*beat;
  vec2 p=vec2(fract(heartAngle*.15915)-.5,r-.906);
  p*=vec2(1.,1.26);
  p.y+=.043-abs(p.x)*.54;
  float love=length(p)-.102;
  float alpha=flatInk(tongue);
  color=mix(mix(plum,vec3(1.,.164,.342),flatInk(love+.02)),color,alpha);
  finalColor=over(color,max(alpha,.83*flatInk(love)));
}`;

// Four ways to be hit by a fish. A torn star, a ring of speed lines, the
// batter coming off and a print of the fish itself. Outlines are redrawn
// twelve times a second, like ink.
const knockout = `
vec4 star(vec2 q,float boil){
  vec2 v=turn(q,-.38+.22*swing+1.7*encore);
  float a=atan(v.y,v.x+.0001);
  float r=length(v);
  float points=11.+3.*mod(encore,3.);
  float at=a*points*.15915+.14;
  float teeth=abs(fract(at)-.5);
  float tip=(.13+.13*scrap(vec2(mod(floor(at),points)+3.,encore+boil)))*pow(2.*teeth,2.);
  float size=.611+.083*sin(a*8.)+.044*cos(a*7.)+tip;
  float cutting=r-size;
  float inner=r-.822*size;
  vec2 cell=turn(v,.49)*vec2(24.,19.);
  float dots=1.-smoothstep(.165,.249,length(fract(cell)-.5));
  vec3 flame=mix(jelly(),gold,smoothstep(-.09,-.018,inner)*.5+.15);
  vec3 paint=mix(plum,flame,flatInk(cutting+.027));
  paint=mix(paint,cream,gleam(inner,.022));
  paint*=1.-.244*dots*flatInk(cutting);
  return vec4(paint,flatInk(cutting));
}
vec4 speed(vec2 q,float boil){
  float r=length(q);
  float lane=atan(q.y,q.x+.0001)*5.0929;
  float id=mod(floor(lane),32.);
  float luck=scrap(vec2(id+2.,encore+boil));
  float from=.36+.27*luck+.14*beat;
  float width=min(.17*(r-from),.62*(.99-r))*(.7+.5*luck);
  float d=abs(fract(lane)-.5)*.19635*r-width;
  vec3 ray=mix(cream,mix(gold,jelly(),step(1.5,mod(id,3.))),step(.5,mod(id,3.)));
  return vec4(mix(plum,ray,flatInk(d+.014)),flatInk(d));
}
vec4 batter(vec2 q,float boil){
  float a=atan(q.y,q.x+.0001);
  float r=length(q);
  float lobes=abs(sin(a*3.5+encore))+.55*abs(sin(a*6.5-encore+.13*boil));
  float crust=r-.56-.15*lobes;
  float lane=q.x*4.6;
  float luck=scrap(vec2(floor(lane)+9.,encore));
  float drip=rounded(vec2((fract(lane)-.5)/4.6,q.y-.4),vec2(.062,.16+.46*luck*beat),.062);
  crust=min(crust,max(drip,abs(q.x)-.54));
  vec2 grid=turn(q,.4)*6.4;
  grid.x+=.5*mod(floor(grid.y),2.);
  float fat=scrap(floor(grid)+11.);
  vec2 blister=fract(grid)-.5+.26*vec2(cos(fat*40.),sin(fat*40.));
  float bubble=length(blister)-.05-.24*fat*fat-.03*sin(beat*9.+fat*30.);
  vec3 fried=mix(vec3(.67,.28,.03),vec3(1.,.73,.24),smoothstep(0.,.17,-crust));
  fried=mix(fried,vec3(1.,.83,.42),.7*flatInk(bubble));
  fried=mix(fried,vec3(.72,.34,.04),.9*gleam(bubble,.035));
  fried=mix(fried,cream,flatInk(length(blister+.4*fat*vec2(.18,.24))-.09*fat));
  return vec4(mix(plum,fried,flatInk(crust+.025)),flatInk(crust));
}
vec4 stamp(vec2 q,float boil){
  vec2 v=turn(q,.16-.3*swing)*1.06;
  v.y+=.03*sin(v.x*7.+boil);
  float body=(length((v-vec2(.17,0.))/vec2(.68,.42))-1.)*.42;
  vec2 fork=vec2(v.x+.63,abs(v.y)-.23);
  float tail=(length(turn(fork,.8)/vec2(.35,.13))-1.)*.13;
  float back=(length((v-vec2(-.02,-.36))/vec2(.33,.2))-1.)*.2;
  float comb=.04*abs(sin(v.x*21.))-.05;
  float fin=max(back-comb-.05,v.x-.2);
  float belly=(length(turn(v-vec2(.04,.4),.7)/vec2(.2,.1))-1.)*.1;
  float fish=min(min(body,tail),min(fin,belly));
  float row=floor(v.y*11.);
  vec2 scale=vec2(fract(v.x*9.+.5*mod(row,2.))-.5,fract(v.y*11.)-.5);
  float scales=gleam(length(scale*vec2(1.,.8)+vec2(.3,0.))-.46,.045)*step(v.x,.4);
  float gill=gleam(length((v-vec2(.78,0.))*vec2(1.,.75))-.36,.016)*flatInk(body+.05);
  float eye=length(v-vec2(.6,-.1));
  vec3 skin=mix(vec3(.05,.3,.62),vec3(.16,.72,.87),smoothstep(-.3,.34,v.y));
  skin=mix(skin,cream,.85*max(scales*flatInk(fish+.05),gill));
  skin=mix(skin,cream,flatInk(eye-.092));
  float cross=min(abs(v.x-.6-v.y-.1),abs(v.x-.6+v.y+.1));
  skin=mix(skin,plum,flatInk(max(cross-.024,eye-.075)));
  skin=mix(plum,skin,flatInk(fish+.022));
  return vec4(mix(cream,skin,flatInk(fish)),flatInk(fish-.045));
}
void main(){
  vec2 q=(vUV-.5)*2.;
  float boil=mod(floor(clockTime*12.),7.);
  vec4 print=take<.5?star(q,boil):take<1.5?speed(q,boil):take<2.5?batter(q,boil):stamp(q,boil);
  finalColor=over(print.rgb,print.a);
}`;

/** Compiling a single chosen plate keeps unused powers out of the GPU. */
export const PLATES = {
  dentures: ink + bite,
  carbon: ink + xerox,
  flush: ink + drain,
  disco: ink + disco,
  frog: ink + courtship,
  cod: ink + knockout,
};
