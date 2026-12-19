/** One sample for the live picture, one for the torn negative. The splice
 * tracks the passing horse while scratches and perforations move with film. */
export const NITRATE = `
in vec4 vFilterSize;
in vec2 vFilterCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec4 uStock;
uniform vec4 uLamp;
uniform vec4 uPicture;
uniform float uDetail;
uniform float uReduced;

vec3 sampleFrame(vec2 p) {
  vec2 q=p*vFilterSize.xy*vFilterSize.zw;
  return texture(uTexture,clamp(q,uInputClamp.xy,uInputClamp.zw)).rgb;
}

float stamp(vec2 v,vec2 h,float r){
 vec2 q=abs(v)-h+vec2(r);
 return length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-r;
}

float scar(vec2 p,float now,float frame){
 float seed=hash(vec2(floor(now*4.),17.));
 float x=.13+seed*.71;
 float d=abs(p.x-x+.007*p.y+.0014*sin(p.y*18.3+frame));
 float scratch=1.-smoothstep(.0003,.0027,d);
 float exposure=hash(vec2(7.6,frame));
 return scratch*exposure*smoothstep(.33,.63,seed);
}

// Print a moving gate with rounded perforations, a gold frame border and
// a sprocket shadow. Never unroll edges into the HUD or touch controls.
vec3 perforate(vec3 col,vec2 p,float t,float drift,vec2 span) {
 float slot=min(p.x,1.-p.x)*span.x;
 float travel=floor(t*15.)*.027+drift;
 vec2 notch=vec2(slot-.021,fract((p.y*span.y+travel)*12.8)-.5)*vec2(1.,.076);
 float hole=1.-smoothstep(.0,.002,stamp(notch,vec2(.011,.016),.004));
 vec3 frame=mix(vec3(.072,.031,.073),vec3(.974,.901,.767),hole);
 vec2 halfSize=span*.5-vec2(.042,.018);
 float edge=stamp((p-.5)*span,halfSize,.033);
 vec3 paper=mix(frame,vec3(.92,.733,.421),1.-smoothstep(.0005,.0023,abs(edge-.0036)));
 return mix(col,paper,smoothstep(-.001,.002,edge));
}
vec3 positive(vec2 q,vec2 span,float t,float drift){
 float frame=mod(floor(t*15.),92.);
 float len=length(q-.5);
 float vignette=1.-smoothstep(.196,.78,len);
 vec2 pull=vec2(hash(vec2(frame,14.)),hash(vec2(frame,29.)))-.5;
 vec2 uv=q+.0028*pull/span;
 vec3 scene=sampleFrame(uv);
 float luma=dot(scene,vec3(.267,.61,.123));
 float contrast=smoothstep(.133,.885,luma);
 vec3 amber=vec3(1.,.846,.603);
 vec3 noir=vec3(.922,.948,.92);
 vec3 paper=mix(amber,noir,uStock.w);
 vec3 ink=vec3(.098,.049,.104);
 vec3 sepia=mix(ink,paper,contrast);
 sepia*=.62+.39*vignette;
 if(uDetail>.56){
   // Slightly misregistered black plate around the painted subjects.
   vec2 delta=vec2(1.31,-1.55)/vFilterSize.xy;
   float line=dot(sampleFrame(uv+delta),vec3(.267,.61,.123))-luma;
   sepia*=1.-.41*smoothstep(.08,.35,abs(line));
   float grain=hash(mod(floor(q*vFilterSize.xy*.73)+frame,121.));
   sepia+=.082*(grain-.5);
   sepia+=vec3(.69,.60,.45)*scar(q,t,frame);
   vec2 cell=span*q*13.;
   float spot=hash(floor(cell)+frame);
   float fleck=1.-smoothstep(.024,.063,length(fract(cell)-.5));
   sepia=mix(sepia,vec3(.99,.939,.85),step(.966,spot)*fleck*.83);
 }
 // Hand tint the red ink and gold of the timing flags.
 float chrome=smoothstep(.13,.41,scene.r-max(scene.g,scene.b));
 float gold=smoothstep(.58,.88,min(scene.r,scene.g)-scene.b);
 float signal=smoothstep(.13,.32,scene.g-max(scene.r,scene.b));
 sepia=mix(sepia,scene,max(signal,.44*chrome+.78*gold));
 return perforate(sepia,q,t,drift,span);
}

void main(){
 vec2 uv=vFilterCoord;
 vec2 span=vFilterSize.xy/min(vFilterSize.x,vFilterSize.y);
 float t=uStock.x;
 float cover=uStock.y;
 float fade=uStock.z;
 vec2 origin=uLamp.xy;
 float density=uLamp.z;
 vec2 p=(uv-origin)*span;
 float cone=1.-smoothstep(-.002,.023,abs(p.y)-p.x*density);
 float arrival=smoothstep(.18,.99,cover);
 float strength=max(arrival,cone*smoothstep(.0,.33,cover));
 vec3 real=sampleFrame(uv);
 vec2 centre=uPicture.xy;
 float punch=uPicture.z;
 float slip=uPicture.w;
 vec2 v=(uv-centre)*span;
 vec2 outside=uv-.5;
 vec2 q=uv;
 float torn=0.,tip=0.,curl=0.,flash=0.;
 float travel=slip;
 if(punch>0.){
   float r=length(v);
   vec2 dir=v/max(.002,r);
   float angle=(atan(v.y,v.x+.0002)+3.14159)*3.342;
   float f=fract(angle);
   float section=floor(angle);
   float segment=hash(vec2(section,39.));
   float points=1.-abs(2.*f-1.);
   float radius=length(outside-(centre-.5));
   float cut=.17*smoothstep(.0,.24,punch)+1.23*smoothstep(.11,1.02,punch);
   float fracture=radius-cut*(.69+.279*points+.38*segment);
   float ridge=smoothstep(.006,.064,punch)*(1.-smoothstep(.76,.985,punch));
   torn=1.-smoothstep(-.002,.002,fracture);
   tip=1.-smoothstep(.001,.011,abs(fracture));
   float fold=1.-smoothstep(.0,.072,abs(fracture));
   curl=fold*ridge;
   float distanceAway=clamp(cut*.9,.0,.7)*segment;
   vec2 skim=dir*(fold*.112+distanceAway);
   q-=skim*ridge/span;
   q.x+=(f-.5)*ridge*.035;
   q.y+=ridge*.09*sin(segment*6.+punch*3.);
   flash=(1.-smoothstep(.011,.093,abs(fracture)))*ridge;
 }else if(slip>.0){
   // A missed cue lets the strip jump its sprockets. We see the next
   // exposure upside down before the picture runs out.
   float roll=slip;
   if(uLamp.w>0.){
     // Jam the film on the pony, letting its sides buckle and flip.
     // Hold the mirror column too or the next frame clones her upside down.
     float dx=min(abs(uv.x-centre.x),abs(1.-uv.x-centre.x))*span.x;
     float edge=max(.05,min(centre.x,1.-centre.x)*span.x-.05);
     float fold=min(uLamp.w*1.85,edge);
     roll*=smoothstep(min(uLamp.w*1.19,fold*.84),fold,dx);
     // Burn the live performer through the stuck print.
     float radius2=uLamp.w*uLamp.w;
     float matte=1.-smoothstep(radius2,radius2*2.25,dot(v,v));
     torn=matte*smoothstep(.0,.012,slip);
   }
   q.y+=roll;
   if(q.y>1.){q.y=2.-q.y;q.x=1.-q.x;}
 }
 vec3 print=positive(q,span,t,travel);
 print=mix(print,vec3(.997,.784,.568),curl*.93);
 print=mix(print,vec3(.137,.044,.069),tip);
 vec3 peeled=mix(print,real,torn);
 vec3 light=vec3(1.,.807,.254)*(.21*cone)*(1.-arrival)*(1.-smoothstep(.0,1.1,length(p)));
 vec3 theatre=mix(real,peeled,strength)+light*strength;
 theatre+=flash*vec3(.35,.16,.094);
 finalColor=vec4(clamp(mix(real,theatre,fade*(1.-uReduced*.2)),0.,1.),1.);
}`;
