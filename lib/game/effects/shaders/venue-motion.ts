/** Venue and road cards share the panned origin and size of their actual
 * painting in CSS pixels, and the same replay clock and quiet centre. */
export const LANDMARKS = `
uniform vec4 uPrint;

vec2 mark(float x,float y){
  return (uPrint.xy+vec2(x,y)*uPrint.zw)/uField.xy;
}

// Keep the fragment phase small on mediump. Whole turns close the loop.
float cycle(float turns){
  return turn*fract(uField.z*turns);
}

float distant(float x){
  return .178+.548*smoothstep(.046,.366,abs(x-.438));
}
`;

/** Three lights track the print. The travelling silhouettes also work
 * when a portrait crop hides a landmark. */
export const VENUE_CARDS = `
${LANDMARKS}
vec2 landmarks(float i,float beat){
  float h=uPrint.w;
  float swing=sin(beat*9.);
  float pulse=.5+.5*sin(beat*31.);
  if(uWorld<12.5){
    if(i<.5)return place(mark(.715,.637),uPrint.zw*vec2(.108,.229),0.,1.,cycle(49.));
    vec2 chimney=i<1.5?mark(.635,.443):mark(.71,.342);
    return place(chimney-vec2(.027,.071)*h/uField.xy,h*vec2(.07,.16),
                 -.36,.82,cycle(19.)+i);
  }
  if(uWorld<13.5){
    if(i<.5)return place(mark(.227,.476),vec2(h*.126),0.,1.,pulse);
    if(i<1.5)return place(mark(.811,.26),vec2(h*.212),.38*swing,.93,cycle(5.));
    return place(mark(.212,.151),vec2(h*.079),beat*2.,.95,pulse);
  }
  if(uWorld<14.5){
    // Keep .01 outside the spill and searchlight masks in heist().
    if(i<.5){
      float y=.5+.5*vUV.y;
      vUV.x=.213-.36*y+vUV.x*(.492+.17*y);
      return place(mark(.782,.62),uPrint.zw*vec2(.118,.146),0.,1.,cycle(61.));
    }
    // Pivot each searchlight at the foot of its beam, on the skyline.
    vec2 tower=i<1.5?mark(.364,.595):mark(.12,.614);
    vUV.x*=.05+.432*(1.-vUV.y);
    vUV.y-=1.;
    vec2 xy=place(tower,h*vec2(.152,.491),.39*sin(beat*6.+i*2.),.94,pulse);
    vUV.y+=1.;
    return xy;
  }
  if(uWorld<15.5){
    if(i>1.5)return place(mark(.214,.636),vec2(h*.124),0.,1.,pulse);
    float wave=fract(.28+.5*i+uField.z*27.);
    float power=smoothstep(.0,.13,wave)*(1.-smoothstep(.46,1.,wave));
    return place(mark(.196,.293),vec2(h*(.029+.292*wave)),0.,power,wave);
  }
  if(uWorld<16.5){
    if(i<.5)return place(mark(.08,.147),h*vec2(.165,.22),0.,.94,cycle(27.));
    if(i<1.5)return place(mark(.829,.387),vec2(h*.098),swing*.29,.84,pulse);
    return place(mark(.815,.19),h*vec2(.112,.143),-.37,1.,pulse);
  }
  if(i<.5)return place(mark(.38,.171),h*vec2(.444,.184),-.547,.94,cycle(11.));
  if(i<1.5){
    float angle=beat*5.;
    vec2 orbit=vec2(cos(angle),sin(angle));
    vec2 ring=mark(.232+.214*orbit.x,.41+.104*orbit.y+.048*orbit.x);
    return place(ring,vec2(h*.059),angle,smoothstep(-.2,.12,orbit.y),pulse);
  }
  return place(mark(.683,.203),h*vec2(.212,.082),.52,.71,cycle(7.));
}

// Rings part, turn and overlap in pairs. Keeping each pair adjacent in
// the batch means both partners survive the reduced-detail cull together.
vec2 wedding(float j,float beat,float scale,float inset){
  float couple=floor(j*.5);
  float hand=mod(j,2.)*2.-1.;
  float seed=fract(.261+.618*couple);
  float sway=sin(beat*7.+seed*turn);
  float span=scale*(.107+.068*seed);
  vec2 c=vec2(across(seed,-1.),.231+.399*fract(.116+.591*couple)+inset);
  c.x+=hand*span*(.225+.103*sway)/uField.x;
  c.y+=.019*sway+hand*.026*sin(beat*4.+seed*turn);
  return place(c,vec2(span),hand*(.41*sway+.46),distant(c.x),hand);
}

vec2 troupe(float j,float beat,float scale,float inset){
  if(j>7.5)return vec2(-1.);
  if(uWorld>12.5 && uWorld<13.5)return wedding(j,beat,scale,inset);
  float seed=aUV.y;
  // Keep heights and wing phases independent from the horizontal
  // traversal. A row of identical discs could read as pickups.
  float lane=fract(.314+j*.54);
  float phase=turn*fract(seed*.693+j*.412);
  float size=fract(j*.233+.61*seed);
  float drift=sin(beat*6.+phase);
  float height=.233+.412*lane+inset;
  float speed=uWorld<12.5?-1.:uWorld<14.5?4.:uWorld<15.5?-3.:-2.;
  vec2 c=vec2(across(seed,speed),height+.023*drift);
  float ink=distant(c.x);
  if(uWorld<12.5){
    float pull=fract(19.*uField.z+phase/turn);
    float h=scale*(.115+.08*size);
    c.y+=.032*smoothstep(.0,.784,pull)*(1.-smoothstep(.73,1.,pull));
    return place(c,h*vec2(.754,1.),.441*drift,ink,pull);
  }
  if(uWorld<14.5){
    float flap=sin(beat*(59.+floor(seed*18.))+phase);
    c.y+=.055*sin(c.x*9.+beat*4.)-.011*flap;
    float w=scale*(.127+.134*size);
    return place(c,w*vec2(1.,.569),.127*drift,ink,flap);
  }
  if(uWorld<15.5){
    float bass=.5+.5*sin(beat*31.+lane*2.);
    float d=scale*(.087+.087*size)*(.93+.102*bass);
    c.y+=.046*sin(beat*11.+6.*c.x);
    float bank=.338+.612*abs(sin(beat*9.+phase));
    return place(c,d*vec2(1.,bank),.623*drift,ink,cycle(13.)+phase);
  }
  if(uWorld<16.5){
    float kick=smoothstep(.08,.88,sin(beat*14.+phase));
    float h=scale*(.141+.096*size);
    c.y-=.036*kick;
    return place(c,h*vec2(.805,1.),.13*drift+.18*kick,ink,kick);
  }
  c.y+=.032*sin(beat*3.+phase);
  float h=scale*(.132+.111*size);
  float tumble=beat*(2.+floor(4.*size))+phase+.38*drift;
  return place(c,h*vec2(.693,1.),tumble,ink,cycle(9.)+phase);
}

// Drips, petals, blood and loose corn move on their own small layer.
// Let every trajectory fade out before returning to its starting point.
vec2 scraps(float j,float beat,float unit){
  float seed=aUV.y;
  float phase=turn*fract(j*.571);
  float travel=fract(j*(.231+.037*j)+uField.z*(5.+floor(seed*4.)));
  float flutter=sin(phase+beat*9.);
  float x=across(fract(seed*2.+.137*j),-1.)+.043*flutter;
  float y=.071+.89*travel;
  float alpha=smoothstep(.0,.16,travel)*(1.-smoothstep(.79,1.,travel));
  float w=(.027+.032*seed)*unit;
  if(uWorld<12.5 || (uWorld>13.5 && uWorld<14.5))y=.08+.92*travel*travel;
  if(uWorld>14.5)y=1.-y;
  return place(vec2(x,y),vec2(w),.54*flutter,(.32+.537*distant(x))*alpha,.5+.5*flutter);
}

vec2 cards(float i,float beat,float unit,float compact){
  if(i<2.5)return landmarks(i,beat);
  if(i<16.5){
    float size=min(uField.x,uField.y*(1.+.244*compact));
    return troupe(i-3.,beat,size,.104*compact);
  }
  return scraps(i-17.,beat,unit);
}
`;
