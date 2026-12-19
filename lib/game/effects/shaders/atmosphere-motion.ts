/** The light cards and their ink share the beam edges and travelling stave. */
export const TOUR_LINES = `
float stave(float x,float beat){
  return .27*sin(x*3.9+beat)+.093*sin(x*8.2-beat);
}
float fanWidth(float y){
  return uWorld>8.5?.55-.29*y:.41+.17*y;
}
`;

/**
 * Both touring casts use one batch of small rectangles. Their UVs carry
 * an ordinal and a seed. Place them in CSS pixels in the vertex stage so
 * a wingbeat costs four evaluations, even on a very large display.
 */
export function weatherVertex(cards: string, lines = '') {
  return `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
out vec4 vColor;
out vec4 vCard;
out float vHeight;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
uniform mediump float uWorld;
uniform mediump float uDetail;
uniform vec4 uField;

const float turn=6.2831853;
${lines}

// Offset a local square in screen space. vCard.z carries an articulation
// or light phase. vCard.w is the feather of a contour in local units.
vec2 place(vec2 centre, vec2 size, float tilt, float ink, float phase){
  float c=cos(tilt), s=sin(tilt);
  vec2 offset=mat2(c,s,-s,c)*(size*.5*vUV);
  vColor*=ink;
  vCard.zw=vec2(phase,1.5/min(size.x,size.y));
  return centre+offset/uField.xy;
}
float across(float x,float speed){
  return fract(x+speed*uField.z-.036*uField.w)*1.38-.19;
}

${cards}
vec2 tour(){
  float i=aUV.x;
  if(uDetail<.75){
    if(i>16.5 || i==2.)return vec2(-1.);
    if(i>2.5 && mod(i-3.,4.)>1.5)return vec2(-1.);
  }
  float beat=turn*uField.z;
  float unit=min(uField.x,uField.y);
  // On very short skies the scoreboard takes up almost the top third.
  // Keep the beams and their cues together below it. Rising bubbles and
  // cells keep their original paths so they still wrap offscreen.
  float compact=1.-smoothstep(210.,360.,uField.y);
  return cards(i,beat,unit,compact);
}

void main(){
  vUV=2.*aPosition-1.;
  vColor=uWorldColorAlpha*uColor;
  vCard=vec4(aUV,0.,0.);
  vec2 p=tour();
  vHeight=p.y;
  vec3 screen=uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(p,1.);
  gl_Position=vec4(screen.xy,0.,1.);
}
`;
}

/** Card motion for the second circuit, from Royal Flush Reef to Cuckoo Doomsday. */
export const WEATHER_VERTEX = weatherVertex(
  `
// Draw only where the light can reach. Inset the corners before place()
// to trim transparent margins without moving the surviving pixels or
// changing their feather. The fine outer ray ends at .61*fan+.087,
// inside even the narrowest fan (.24). Leave .01 beyond each edge.
vec2 lights(float i,float beat,float unit){
  float side=2.*i-3.;
  float wave=sin(beat*5.+i*2.);
  vec2 extent=uField.xy;
  if(uWorld<6.5){
    if(i<.5)return place(vec2(.5,.293),extent*vec2(1.,.48),0.,1.,beat*4.);
    vUV.x*=fanWidth(vUV.y)+.01;
    return place(vec2(.5+side*.25,.32),vec2(.24*unit,.84*extent.y),
                 -.26*side+.08*wave,.92,beat*3.);
  }
  if(uWorld<7.5){
    vUV.x*=.9;
    return place(vec2(.18+.31*i+.015*wave,.5),vec2(.22*unit,.62*extent.y),
                 .15*wave,1.,beat*6.+i*1.91);
  }
  if(uWorld<8.5){
    vUV.x*=fanWidth(vUV.y)+.01;
    return place(vec2(.12+.077*i,.31),vec2((.19-.038*i)*unit,.84*extent.y),
                 -.49+.058*wave,1.,beat*3.);
  }
  if(uWorld<9.5){
    if(i<.5){
      vUV.y*=.68;
      return place(vec2(.5,.39),extent*vec2(1.,.36),0.,1.,beat*3.);
    }
    vUV.x*=fanWidth(vUV.y)+.01;
    return place(vec2(.5+.211*side,.415),vec2(.44*unit,.81*extent.y),
                 side*.44+.24*wave,1.,beat*4.);
  }
  if(uWorld<10.5){
    vUV.x*=min(1.,.6+8./unit);
    return place(vec2(.19+.31*i,.45),vec2(.19*unit,.76*extent.y),
                 (i-1.)*.33+.06*wave,1.,beat*3.+i*2.);
  }
  vUV.y*=.91;
  // Keep the full diagonal tail outside the frame when it wraps.
  float x=1.06*across(.34*i+.14,5.)-.03;
  float slope=.19+.09*i;
  float heading=atan(slope*uField.y/uField.x);
  return place(vec2(x,.14+.144*i+slope*x),unit*vec2(.42,.09),
               heading,.9,.5+.5*wave);
}

// Tip each pair of glasses in together. Tilt the free surface of the
// wine in the opposite direction in the fragment stage.
vec2 toast(float j,float beat,float unit){
  if(j>9.5)return vec2(-1.);
  float pair=floor(j*.5);
  float side=mod(j,2.)*2.-1.;
  float seed=fract(pair*.618+.3);
  float clink=smoothstep(.0,.94,sin(beat*14.+pair*1.9));
  vec2 centre=vec2(across(seed,2.),.23+.45*fract(pair*.4+.24));
  float h=(.112+.073*seed)*unit;
  float tilt=-side*(.065+.3*clink);
  centre.x+=side*h*(.408-.121*clink)/uField.x;
  centre.y-=h*(.2*clink+.21*sin(beat*5.+pair*1.9))/uField.y;
  return place(centre,h*vec2(.78,1.),tilt,.96,tilt);
}

vec2 notes(float j,float beat,float unit){
  float x=across(.036+j/14.,-3.);
  float pitch=mod(j*2.+floor(j*.25),5.)-2.;
  float h=(.076+.025*aUV.y)*unit;
  float y=.39+.18*(stave(x*2.-1.,beat*3.)+.133*pitch);
  // Swing around the head so the pitch stays on its line.
  vec2 head=vec2(-.17,.46);
  vUV-=head;
  vec2 offset=place(vec2(x,y),h*vec2(.74,1.),
                    -.124+.072*sin(beat*7.+j),.95,pitch);
  vUV+=head;
  return offset;
}

// Two equal gears, rotating in opposite directions. A half-tooth offset
// lets the right cog receive the teeth on the left.
vec2 cogs(float j,float beat,float unit){
  if(j>9.5)return vec2(-1.);
  float pair=floor(j*.5), side=mod(j,2.)*2.-1.;
  float seed=fract(.27+.618*pair);
  float d=(.092+.116*seed)*unit;
  vec2 centre=vec2(across(seed,-1.),.22+.445*fract(pair*.4+.39));
  float bank=.51*sin(beat*2.+pair*3.);
  centre+=vec2(cos(bank),sin(bank))*(.402*d*side)/uField.xy;
  float twist=beat*3.+.021*sin(beat*48.);
  float tilt=bank+twist*side+step(0.,side)*.2617994;
  return place(centre,vec2(d),tilt,.92,side);
}

vec2 figures(float j,float beat,float unit){
  float seed=aUV.y;
  float phase=turn*seed;
  float lane=fract(j*.75487767+.13);
  // Alternate pairs survive on older devices. Stagger those eight
  // centres by eighths so the quiet pose keeps figures below the HUD.
  float row=floor(j*.5);
  float lift=fract(.87+row/16.+.5*mod(j,2.)+uField.z*(2.+mod(row,2.)));
  if(uWorld<6.5){
    float w=(.051+.089*seed)*unit;
    vec2 c=vec2(across(seed,0.)+.03*sin(beat*9.+phase),1.1-1.2*lift);
    return place(c,vec2(w),.26*sin(beat*6.+phase),1.,seed);
  }
  if(uWorld<7.5)return toast(j,beat,unit);
  if(uWorld<8.5){
    if(j>6.5)return vec2(-1.);
    float x=across(seed,4.+floor(lane*4.));
    float y=.215+.342*lane+.023*sin(beat*6.+phase);
    float flap=sin(beat*(29.+floor(seed*6.))+phase);
    float width=(.129+.15*seed)*unit;
    return place(vec2(x,y),width*vec2(1.,.57),.08*sin(phase+beat*5.),
                 .76+.24*seed,flap);
  }
  if(uWorld<9.5)return notes(j,beat,unit);
  if(uWorld<10.5){
    float w=(.082+.115*lane)*unit;
    float split=.5+.5*sin(beat*12.+phase);
    vec2 c=vec2(across(seed,-1.)+.031*sin(beat*4.+phase),1.13-1.26*lift);
    return place(c,vec2(w),.54*sin(phase+beat*3.),.98,split);
  }
  return cogs(j,beat,unit);
}

// Tiny motes occupy separate fragments only on the full-detail tier.
vec2 motes(float j,float beat,float unit){
  float seed=aUV.y;
  float phase=turn*seed;
  float glow=.5+.5*sin(phase+beat*16.);
  float swim=fract(j*.754878+uField.z*(4.+floor(seed*5.)));
  vec2 centre=vec2(across(seed,-1.)+.027*sin(beat*5.+phase),1.04-1.08*swim);
  float size=(.019+.035*seed)*unit;
  float angle=.42*sin(phase+beat*7.);
  if(uWorld>7.5 && uWorld<8.5){
    centre.y=.24+.84*(1.-swim);
    float ember=smoothstep(.03,.2,swim)*(1.-smoothstep(.74,1.,swim));
    return place(centre,size*vec2(.36,1.),.31+.21*angle,ember,glow);
  }
  if(uWorld>10.5)centre.y=1.-centre.y;
  return place(centre,vec2(size),angle,.52+.48*glow,glow);
}

vec2 cards(float i,float beat,float unit,float compact){
  float inset=.119*compact;
  if(i<2.5)return lights(i,beat,unit)+vec2(0.,inset);
  if(i<16.5){
    float scale=min(uField.x,uField.y*(1.+.244*compact));
    vec2 p=figures(i-3.,beat,scale);
    if(uWorld>6.5 && (uWorld<9.5 || uWorld>10.5))p.y+=inset;
    return p;
  }
  return motes(i-17.,beat,unit);
}

`,
  TOUR_LINES,
);
