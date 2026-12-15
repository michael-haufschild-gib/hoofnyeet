/** A moving eclipse. Bend the rendered scene near the skillet. Outgoing
 * ripples and red light cross the lens only with a centre hit. */
export const MIRAGE = `
in vec4 vFilterSize;
in vec2 vFilterCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec4 uSun;
uniform vec4 uOccult;
uniform vec4 uGlare;

vec3 sky(vec2 uv){
 vec2 at=uv*vFilterSize.zw*vFilterSize.xy;
 return texture(uTexture,clamp(at,uInputClamp.xy,uInputClamp.zw)).rgb;
}

float twinkle(vec2 p,float t){
 vec2 lattice=p*21.;
 vec2 tile=floor(lattice);
 float seed=hash(tile);
 if(seed<.71)return .0;
 vec2 d=abs(fract(lattice)-vec2(.17+.54*hash(tile.yx),.29+.45*seed));
 float flake=max(d.x,d.y)+3.4*min(d.x,d.y);
 return (1.-smoothstep(.012,.213,flake))*(.54+.45*cos(seed*32.+t*4.));
}

vec3 emulsion(vec2 spot,float r){
 vec2 aperture=abs(spot);
 float dist=max(aperture.x*.864+aperture.y*.5,aperture.y);
 float lens=1.-smoothstep(r*.9,r,dist);
 float rim=smoothstep(r*.79,r*.985,dist)*lens;
 return (.073*lens+.314*rim)*vec3(.81,.28,.73);
}

vec3 flare(vec2 p, vec2 centre,vec2 sun,float t,float flareStrength){
 vec2 axis=centre-sun;
 vec2 offset=p-centre;
 float point=length(offset-axis*.38);
 vec3 blue=vec3(.22,.57,1.)*max(0.,.46-6.*point);
 vec3 ghost=emulsion(offset-axis*.76,.146)+emulsion(offset-axis*.63,.046);
 float h=abs(p.y-sun.y-.063-.05*sin(t*2.));
 float sharp=1.-smoothstep(.001,.021,h);
 float soft=1.-smoothstep(.0,.108,h);
 float tail=1.-smoothstep(.0,.794,abs(p.x-sun.x));
 return flareStrength*(ghost+blue+vec3(1.,.53,.093)*tail*(sharp*.43+soft*.18));
}

void main(){
 vec2 span=vFilterSize.xy/min(vFilterSize.x,vFilterSize.y);
 vec2 p=vFilterCoord*span;
 vec2 q=p-uSun.xy;
 float rad=max(.04,uSun.z);
 float r=length(q);
 float t=uSun.w;
 float night=uOccult.x;
 float age=uOccult.y;
 float still=uOccult.z;
 float arrival=uOccult.w;
 float power=uGlare.x;
 float detail=uGlare.y;
 float jet=power*(1.-smoothstep(.28,.97,age));
 float delta=r-rad-max(.0,age)*1.46;
 float shock=(1.-smoothstep(.0,.13,abs(delta)))*jet;
 float mask=1.-smoothstep(.14,.88,vFilterCoord.y);
 float rim=r/rad;
 float heat=(1.-smoothstep(1.2,2.77,rim))*smoothstep(.67,1.12,rim);
 float plume=(1.-smoothstep(1.,2.,abs(q.x/rad)))*mask*smoothstep(.0,.12,-q.y);
 float boil=max(heat,plume*.76);
 vec2 uv=vFilterCoord;
 vec2 dir=q/max(r,.012);
 if(still<.5 && (boil>.001||shock>.001)){
   vec2 wind=vec2(sin(p.y*121.+7.*t+p.x*29.),cos(62.*p.y+4.*t));
   wind+=vec2(.7*sin(p.y*63.+t*12.+wind.y),.29*sin(t*6.1+wind.x));
   uv+=arrival*(wind*boil*.0031+dir*shock*delta*.46)/span;
 }
 vec3 c=sky(uv);
 if(detail>.8 && shock>.001 && still<.5){
    vec2 split=.011*dir*shock/span;
    c.r=sky(uv+split).r;
    c.b=sky(uv-split).b;
 }
 float dark=night*mask*smoothstep(.991,1.45,rim);
 vec3 midnight=vec3(.048,.014,.211)+c*vec3(.207,.147,.49);
 if(dark>.022)midnight+=vec3(.737,.918,1.)*twinkle(p,t);
 c=mix(c,midnight,dark);
 float edge=abs(rim-1.);
 float ring=1.-smoothstep(.0,.143,edge);
 float mist=1.-smoothstep(.0,.77,edge);
 c+=vec3(1.,.56,.083)*arrival*(ring*.53+mist*.17+shock*.38);
 float rays=uGlare.z;
 if(rays>.014)c+=flare(p,span*.5,uSun.xy,t,rays);
 finalColor=vec4(min(c,vec3(1.)),1.);
}
`;
