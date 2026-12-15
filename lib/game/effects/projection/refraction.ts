/** Pixel coordinates are relative to the short side. The three smaller
 * bubbles get the same interference pattern as the one around the pony. */
export const SOAP = `
in vec4 vFilterSize;
in vec2 vFilterCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec4 uSphere;
uniform vec4 uOne;
uniform vec4 uTwo;
uniform vec4 uThree;
uniform vec4 uState;
uniform float uStill;
uniform float uDetail;

vec3 exposed(vec2 uv) {
 return texture(uTexture,clamp(uv*vFilterSize.zw*vFilterSize.xy,uInputClamp.xy,uInputClamp.zw)).rgb;
}

float ds(vec2 x,vec4 b) {
 vec2 d=x-b.xy;
 return dot(d,d)-b.z*b.z;
}
float dist(vec2 x,vec4 b) {
 return length(x-b.xy)-b.z;
}

// Smaller balls fuse together like a pair of drops. Blend the lens normals
// only within the joining neck. Away from that area they're simple spheres.
vec4 soapPair(vec2 p, vec4 a,vec4 b){
 float k=max(.001,.32*min(a.z,b.z));
 float h=clamp(.5+.5*(dist(p,b)-dist(p,a))/k,0.,1.);
 return mix(b,a,h);
}

float rounded(float d,float radius,float blur){
 return 1.-smoothstep(radius-blur,radius+blur,d);
}

vec3 iridescence(vec3 n,float t){
 float film=1.3*n.y+.34*n.x+.47*sin(3.*n.x+1.4*t)+.22*sin(5.*n.y-t);
 float shift=12.*n.z+3.*film+1.35*t;
 return .59+.41*cos(vec3(shift)+vec3(.21,2.27,4.61));
}

float shine(vec3 n){
 float l=length((n.xy-vec2(-.41,-.589))*vec2(.85,1.56));
 float o=length(n.xy-vec2(-.214,-.753));
 float arc=length(n.xy-vec2(.68,.194));
 float contour=abs(n.z-.493);
 float glint=rounded(contour,.052,.021)*rounded(arc,.537,.047);
 return max(max(rounded(l,.119,.019),rounded(o,.057,.016)),glint*.88);
}

vec3 skin(vec2 p,vec4 b,vec2 span,float r,float mainLens){
 float t=uState.x;
 float ready=uState.y;
 float still=uStill;
 vec2 q=(p-b.xy)/max(.004,b.z);
 float z=sqrt(max(.0,1.-dot(q,q)));
 vec3 n=vec3(q,z);
 vec3 prism=iridescence(n,t);
 float rim=smoothstep(.48+.14*mainLens,1.,r);
 float mirror=smoothstep(.82,.946,r)*(1.-smoothstep(.944,.994,r));
 // Light crosses both walls of a soap film. The centre has almost
 // no power. The horizon bends strongly as it rounds the outside.
 float bell=(.1+.178*z+.055*sin(t*4.+q.y*3.))*(1.-.63*mainLens);
 float power=(bell-.38*rim-.52*mirror)*(1.-still);
 vec2 v=q*b.z/span;
 vec2 uv=vFilterCoord-power*v;
 vec3 picture=exposed(uv);
 if(uDetail>.87 && still<.5){
   vec2 split=v*(.028+.061*rim)*rim;
   picture.r=exposed(uv+split).r;
   picture.b=exposed(uv-split).b;
 }
 float crest=rounded(abs(r-.862),.058,.017);
 float thin=rounded(abs(r-.955),.018,.009);
 float film=.082+.53*rim+.18*crest;
 vec3 seabed=mix(vec3(.034,.16,.472),vec3(.045,.48,.501),ready*mainLens);
 vec3 sky=mix(vec3(.049,.648,.968),vec3(.66,1.,.023),ready*mainLens);
 vec3 air=mix(seabed,sky,clamp(.5-.75*q.y,.0,1.));
 vec3 col=mix(picture,air,film);
 col+=prism*(.13+rim*.49);
 col=mix(col,vec3(.94,1.,1.),max(shine(n),.95*thin));
 float wire=smoothstep(.966,.99,r);
 col=mix(col,vec3(.13,.033,.306),wire*.84);
 float green=ready*mainLens;
 col=mix(col,vec3(.62,1.,.043),green*crest*.77);
 return min(vec3(1.),col);
}

float ring(vec2 p,float age,vec4 b){
 vec2 q=(p-b.xy)/max(.015,b.z);
 float r=length(q);
 float blast=1.+age*1.43;
 float theta=atan(q.y,q.x+.0001)*3.82;
 float cell=fract(theta)-.5;
 float drip=length(vec2(cell*.42,r-blast+.213*sin(floor(theta)*7.1)));
 float edge=abs(r-blast);
 return max(rounded(edge,.024,.014)*.47,rounded(drip,.067,.015));
}

void main(){
 vec2 span=vFilterSize.xy/min(vFilterSize.x,vFilterSize.y);
 vec2 p=vFilterCoord*span;
 vec3 base=exposed(vFilterCoord);
 vec4 color=vec4(base,1.);
 float age=uState.z;
 bool fresh=age<0.;
 vec4 a=uSphere,b=uOne,c=uTwo,d=uThree;
 float side=min(min(ds(p,c),ds(p,b)),ds(p,d));
 float centre=ds(p,a);
 if(side>.001 && (centre>.001 || !fresh) && (fresh||age>.43)){
   finalColor=color;
   return;
 }
 vec4 balls=soapPair(p,soapPair(p,b,c),d);
 float flight=1.-smoothstep(.0,.23,age);
 float primary=fresh&&dist(p,a)<dist(p,balls) ? 1. : 0.;
 vec4 bubble=mix(balls,a,primary);
 float radius=max(.003,bubble.z);
 float r=length(p-bubble.xy)/radius;
 float inside=1.-smoothstep(.968,1.,r);
 if(r<1. && bubble.z>.003){
   vec3 lens=skin(p,bubble,span,r,primary);
   base=mix(base,lens,inside*bubble.w*flight);
 }
 if(!fresh && age<.43 && uStill<.5){
   float wave=ring(p,age,a);
   float heat=wave*(1.-smoothstep(.11,.43,age));
   base=mix(base,vec3(.876,.997,.986),heat);
 }
 finalColor=vec4(mix(color.rgb,base,uState.w),1.);
}
`;
