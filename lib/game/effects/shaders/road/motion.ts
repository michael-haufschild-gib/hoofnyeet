import { LANDMARKS } from '../venue-motion';

/** Three cues follow the print itself. A second, independent cast crosses
 * even a narrow phone crop. Whole cycles close at the 64 s replay seam. */
export const ROAD_CARDS = `
${LANDMARKS}

float alive(float age){
  return smoothstep(.0,.15,age)*(1.-smoothstep(.74,1.,age));
}

vec2 light(float i,float beat){
  float h=uPrint.w;
  float pulse=.5+.5*sin(beat*21.);
  if(uWorld<18.5){
    // Trace a very questionable pulse across the toe tag.
    if(i<.5)return place(mark(.637,.611),uPrint.zw*vec2(.045,.112),0.,1.,cycle(36.));
    if(i<1.5)return place(mark(.516,.36),h*vec2(.227,.142),.38,.95,cycle(17.));
    return place(mark(.712,.314),vec2(.104*h),beat*3.,.74,pulse);
  }
  if(uWorld<19.5){
    // A curved tongue of water breaks into two travelling wakes.
    if(i<.5)return place(mark(.672,.567),h*vec2(.198,.078),.464,.94,cycle(54.));
    float age=fract(.283+i*.5+uField.z*33.);
    vec2 size=vec2(.128,.037)+age*vec2(.153,.054);
    return place(mark(.715,.632),size*h,0.,.97*alive(age),age);
  }
  if(uWorld<20.5){
    if(i<.5)return place(mark(.605,.502),vec2(h*(.224+.033*pulse)),0.,1.,pulse);
    if(i<1.5)return place(mark(.604,.269),vec2(h*.139),beat*2.,.91,1.-pulse);
    float note=fract(.377+uField.z*21.);
    return place(mark(.084,.269),vec2(h*(.125+.174*note)),.73,alive(note),note);
  }
  if(uWorld<21.5){
    if(i<.5)return place(mark(.445,.584),h*vec2(.096,.176),.013,1.,cycle(39.));
    if(i<1.5)return place(mark(.914,.398),h*vec2(.106,.234),.072,.94,cycle(32.));
    // Cut a tapered shaft from the skylight, ending above the floor.
    vUV.x*=.636+.318*vUV.y;
    return place(mark(.487,.312),h*vec2(.276,.611),.286,.94,cycle(4.));
  }
  if(uWorld<22.5){
    if(i<.5)return place(mark(.568,.465),h*vec2(.149,.152),-.041,1.,cycle(16.));
    if(i<1.5)return place(mark(.644,.491),vec2(h*.117),beat*3.,.99,pulse);
    return place(mark(.601,.405),h*vec2(.067,.029),0.,.8,1.-pulse);
  }
  if(i<.5)return place(mark(.648,.429),h*vec2(.074,.098),.039,1.,cycle(51.));
  if(i<1.5)return place(mark(.627,.344),vec2(.212*h),0.,.98,pulse);
  return place(mark(.102,.436),vec2(h*.079),beat*5.,.91,1.-pulse);
}

vec2 parade(float j,float beat,float unit,float compact){
  if(j>7.5)return vec2(-1.);
  float seed=aUV.y;
  float phase=seed*turn;
  float lane=fract(.173+j*.437);
  float size=unit*(.137+.081*fract(.36+j*.317));
  float inset=.113*compact;
  float sway=sin(phase+beat*7.);
  float height=.207+.373*lane+inset;
  if(uWorld<18.5){
    float x=across(seed,-2.)+.015*sway;
    float billow=sin(phase+beat*13.);
    float lift=.038*billow+.019*sway;
    return place(vec2(x,height+lift),size*vec2(.83,1.),.39*sway-.27,
                 distant(x),billow);
  }
  if(uWorld<19.5){
    float x=across(seed,-3.-floor(2.*lane));
    float paddle=sin(phase+beat*27.);
    float wave=.062*sin(9.*x+beat*6.)+.023*paddle;
    return place(vec2(x,height+.071+wave),vec2(size),.21*sway,distant(x),paddle);
  }
  if(uWorld<20.5){
    // Stagger the exits. Independent descent speeds eventually let every
    // visible feather fade at once in a narrow crop.
    float fall=fract(.318+j*.736+uField.z*5.);
    float x=across(seed,-2.)+.041*sway;
    float y=.096+.724*fall+.043*cos(phase+beat*11.)+.7*inset;
    float bank=.648+.247*sin(phase+beat*12.);
    return place(vec2(x,y),size*vec2(bank,1.26),.937*sway+.34,
                 distant(x)*alive(fall),sway);
  }
  if(uWorld<21.5){
    float x=across(seed,1.)+.047*sway;
    float gasp=sin(phase+beat*16.);
    float y=height+.041*sin(phase+beat*11.)+.023*cos(beat*4.);
    return place(vec2(x,y),size*vec2(.972,1.+.087*gasp),.22*sway,distant(x),gasp);
  }
  if(uWorld<22.5){
    float x=across(seed,-4.);
    float roll=beat*(4.+floor(seed*7.))+phase;
    float arc=sin(phase+beat*12.);
    float y=height+.052+.071*arc*arc;
    return place(vec2(x,y),size*vec2(1.12,.941),roll+.55*sway,distant(x),arc);
  }
  // Small fried satellites. Aim the tails along the flight path.
  float x=across(seed,4.+floor(2.*lane));
  float tilt=.265*cos(phase+x*4.);
  float rise=.064*sin(phase+x*4.);
  return place(vec2(x,height+rise),size*vec2(1.436,.718),tilt,distant(x),sway);
}

// The 23 tiny figures never run on the reduced detail tier.
vec2 drifters(float j,float beat,float unit){
  float seed=aUV.y;
  float sway=sin(beat*8.+turn*seed);
  float age=fract(.22+j*.317+uField.z*(5.+floor(seed*5.)));
  float x=across(fract(seed+j*.287),-2.)+.031*sway;
  float y=.058+.876*age;
  float span=unit*(.023+.039*seed);
  float ink=(.346+.513*distant(x))*alive(age);
  if(uWorld<18.5)return place(vec2(x,y),vec2(span),beat*4.+seed,ink,sway);
  if(uWorld<19.5)return place(vec2(x,1.-y),vec2(span),.37*sway,ink,sway);
  if(uWorld<20.5){
    float flap=sin(turn*seed+beat*57.);
    float climb=.175+.508*fract(seed+j*.414)+.037*sway;
    return place(vec2(x,climb),span*vec2(1.359,1.),.34*sway,.77*distant(x),flap);
  }
  if(uWorld<21.5)return place(vec2(x,1.-y),vec2(span),.574*sway,ink,sway);
  if(uWorld<22.5)return place(vec2(x,y),span*vec2(.731,1.19),beat*11.+j,ink,sway);
  return place(vec2(x,y),vec2(span),.253*sway,ink,sway);
}

vec2 cards(float i,float beat,float unit,float compact){
  if(i<2.5)return light(i,beat);
  if(i<16.5){
    float size=min(uField.x,uField.y*(1.+.26*compact));
    return parade(i-3.,beat,size,compact);
  }
  return drifters(i-17.,beat,unit);
}
`;
