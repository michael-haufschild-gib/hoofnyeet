/** Light on the third tour's painted landmarks, then the travelling cast.
 * These are local card coordinates. The cast never samples the backdrop. */
export const VENUE_INKS = `
// A bead of glue goes over the lip and straightens into a thin strand.
// The bank's arterial version pulses across the whole open spillway.
vec4 spill(vec2 p,float phase,bool blood){
  float y=.5+.5*p.y;
  float fall=smoothstep(.0,.12,y)*(1.-smoothstep(.82,1.,y));
  float bend=blood?.213-.36*y:.48-.926*(1.-exp(-5.8*y));
  float width=blood?.482+.17*y:.19+.136*y;
  float x=(p.x-bend)/width;
  float edge=1.-smoothstep(.55,1.,abs(x));
  float flow=sin(11.*y-phase+1.6*x+.36*sin(x*7.));
  float streak=smoothstep(.36,.97,flow)*(.71+.29*sin(10.*x+y*6.));
  vec3 tint=blood?vec3(1.,.371,.14):vec3(1.,1.,.89);
  return paint(mix(tint,vec3(1.,.96,.68),streak),(.087+.54*streak)*fall*edge);
}

float heart(vec2 p){
  float x=abs(p.x);
  float roundTop=length(vec2(x-.261,p.y+.143))-.334;
  return contour(min(roundTop,max(x+.873*p.y-.563,-p.y)));
}

vec4 lagoon(vec2 p,float i,float phase){
  if(i<.5)return spill(p,phase,false);
  float x=p.x-.264*sin(5.*p.y+phase);
  float plume=1.-smoothstep(.02,.652,abs(x));
  float puff=.62+.38*sin(phase+p.y*7.);
  return paint(vec3(1.,.94,.749),.39*plume*puff*(1.-p.y*p.y));
}

vec4 vigil(vec2 p,float i,float phase){
  if(i<.5){
    float glow=1.-smoothstep(.12,.94,length(p));
    float candle=heart(p*(1.78-.34*phase));
    return paint(vec3(1.,.657,.291),(.25*glow+.43*candle)*(.36+.64*phase));
  }
  if(i>1.5)return paint(vec3(1.,.934,.49),.94*phase*glint(p));
  float rim=stroke(length(p)-.641,.013);
  float shine=max(0.,dot(p,vec2(cos(phase),sin(phase))));
  return paint(vec3(1.,.77,.58),.79*rim*shine);
}

vec4 heist(vec2 p,float i,float phase){
  if(i<.5)return spill(p,phase,true);
  float cone=1.-smoothstep(.02,.04+.432*(1.-p.y),abs(p.x));
  float end=1.-smoothstep(.43,1.,abs(p.y));
  return paint(vec3(.81,1.,.762),.227*cone*end);
}

vec4 transmit(vec2 p,float i,float phase){
  float r=length(p);
  if(i>1.5){
    float thump=stroke(r-.44-.21*phase,.05);
    return paint(vec3(1.,.43,.19),.59*phase*thump);
  }
  float ring=stroke(r-.839,.034);
  float pulse=1.-smoothstep(.0,.076,abs(p.y));
  vec3 signal=mix(vec3(1.,.786,.374),vec3(1.,.984,.84),pulse);
  return paint(signal,ring*(.53+.36*pulse));
}

vec4 kiln(vec2 p,float i,float phase){
  if(i>1.5){
    float slit=stroke(p.x-.26*sin(p.y*5.)-.088*sin(p.y*13.),.083);
    return paint(vec3(1.,.57,.069),.72*phase*slit*(1.-p.y*p.y));
  }
  if(i>.5)return paint(vec3(1.,.96,.54),(.28+.72*phase)*glint(p));
  float x=p.x-.235*sin(p.y*3.6+phase);
  float stream=1.-smoothstep(.0,.551,abs(x));
  float heat=smoothstep(.13,.948,sin(p.y*7.+phase));
  return paint(vec3(1.,.449,.083),.53*heat*stream*(1.-p.y*p.y));
}

vec4 exhaust(vec2 p,float i,float phase){
  if(i<.5){
    // Follow the plume up from the plunger, then under its first eddy.
    float arc=.351-.806*smoothstep(-.97,-.49,p.x)+.804*smoothstep(.322,.559,p.x);
    float y=p.y-arc-.122*sin(p.x*6.4-phase);
    float puff=.5+.5*sin(phase*2.-p.x*11.+2.*p.y);
    float curl=stroke(y,.074)+.51*stroke(y-.247*sin(phase+4.*p.x),.057);
    float gas=1.-smoothstep(.073,.391,abs(y));
    return paint(vec3(.899,1.,.364),(.147*gas+.214*curl)*(.39+.61*puff)*(1.-p.x*p.x));
  }
  if(i<1.5)return paint(vec3(1.,.857,.949),.948*glint(p));
  float spiral=stroke(length(p)-.331-.106*sin(4.*p.x+phase),.051);
  return paint(vec3(1.,.865,.997),.62*spiral);
}

vec4 lights(vec2 p){
  float i=vCard.x, phase=vCard.z;
  if(uWorld<12.5)return lagoon(p,i,phase);
  if(uWorld<13.5)return vigil(p,i,phase);
  if(uWorld<14.5)return heist(p,i,phase);
  if(uWorld<15.5)return transmit(p,i,phase);
  if(uWorld<16.5)return kiln(p,i,phase);
  return exhaust(p,i,phase);
}

vec4 horseshoe(vec2 p){
  vec2 q=vec2(abs(p.x),1.326*p.y+.343);
  float band=abs(length(vec2(q.x,max(.0,q.y)))-.49);
  float rim=max(band-.151,-q.y-.572);
  float nails=contour(length(vec2(q.x-.49,abs(q.y+.142)-.226))-.062);
  float rail=contour(rim);
  vec3 iron=mix(vec3(.212,.106,.119),vec3(.997,.609,.121),contour(rim+.088)*(1.-.74*nails));
  // Let the string snap before the bead falls out of the card.
  float load=smoothstep(.0,.774,vCard.z);
  float fall=smoothstep(.72,1.,vCard.z);
  float y=.137+.423*load+.531*fall;
  float neck=max(abs(p.x)-(.137-.08*load),max(p.y-y,.053-p.y));
  float bead=contour(length(p-vec2(0.,y))-.181*smoothstep(.0,.37,vCard.z));
  float thread=smoothstep(.0,.12,vCard.z)*(1.-smoothstep(.72,.784,vCard.z));
  float glue=max(contour(neck)*thread,bead*(1.-fall));
  return paint(mix(iron,vec3(1.,1.,.934),glue),max(.873*rail,.913*glue));
}

vec4 weddingBand(vec2 p){
  float d=abs(length(vec2(p.x,1.131*p.y))-.535);
  float band=contour(d-.104);
  float glimmer=glint((p+vec2(.371,.34))*2.419);
  float ruby=heart((p+vec2(0.,.569))*2.57)*step(0.,vCard.z);
  vec3 gold=mix(vec3(.872,.362,.052),vec3(1.,.934,.552),contour(d-.041));
  vec3 tint=mix(gold,vec3(1.,.102,.338),ruby);
  return paint(mix(tint,vec3(1.),glimmer),max(max(.883*band,ruby),glimmer));
}

// Listen for the flap. Scalloped membranes bend around a rigid head.
vec4 vampire(vec2 p){
  float x=abs(p.x);
  float top=-.11-.409*sin(x*3.4)+.492*vCard.z*x;
  float chord=.658*(1.-x*x)-.21*abs(sin(x*11.));
  float wing=max(top-p.y,p.y-top-chord);
  float body=length(vec2(x*1.3,(p.y-.062)*.694))-.238;
  float ear=max(abs(x-.122)-(.058+.122*(p.y+.331)),abs(p.y+.273)-.186);
  float shape=contour(min(wing,min(ear,body)));
  float skin=contour(wing+.083)*(1.-contour(body));
  float eye=contour(length(vec2(x-.074,p.y+.057))-.052);
  vec3 bat=mix(vec3(.064,.012,.122),vec3(.526,.027,.143),.697*skin);
  return paint(mix(bat,vec3(1.,.837,.112),eye),.861*shape);
}

vec4 vinyl(vec2 p){
  float r=length(p);
  float cut=contour(r-.791)*(1.-contour(r-.058));
  float groove=max(stroke(r-.582,.013),stroke(r-.716,.01));
  float flash=1.-smoothstep(.0,.219,abs(dot(p,vec2(sin(vCard.z),cos(vCard.z)))));
  vec3 shell=mix(vec3(.072,.032,.154),vec3(.417,.414,.833),.51*groove+.39*flash);
  vec3 label=mix(vec3(1.,.098,.342),vec3(1.,.781,.134),vCard.y);
  vec3 record=mix(shell,label,contour(r-.307));
  return paint(record,.833*cut);
}

// The shell halves part on a sawtooth. A tiny cowboy boot kicks out,
// then withdraws under the cap of the egg on the following beat.
vec4 bootEgg(vec2 p){
  float kick=vCard.z;
  float gap=.531*kick;
  float seam=.167+.181*abs(fract(p.x*3.4)-.5);
  vec2 q=p+vec2(.173*kick,gap)*step(p.y,seam);
  float shell=length(vec2(q.x,(q.y-.16)*.87))-.51-.097*q.y;
  float split=min(seam-p.y,p.y+gap-seam);
  float egg=contour(max(shell,split));
  float spots=contour(length(vec2(abs(q.x)-.257,abs(q.y-.117)-.283))-.084);
  vec3 cream=mix(vec3(.294,.083,.043),vec3(1.,.935,.637),
                 contour(shell+.071)*(1.-.703*spots));
  vec2 b=p-vec2(.081,.47*(1.-kick));
  float shaft=max(abs(b.x+.16)-.176,abs(b.y+.131)-.283);
  float toe=length(vec2(b.x-.069,(b.y-.074)*2.38))-.385;
  float sole=max(abs(b.x-.047)-.396,abs(b.y-.169)-.042);
  float boot=contour(min(min(shaft,toe),sole))*kick;
  float gild=glint((b+vec2(.158,.133))*4.92);
  vec3 leather=mix(vec3(.622,.077,.016),vec3(1.,.841,.161),gild);
  vec3 heel=mix(leather,vec3(.161,.019,.044),contour(sole));
  return paint(mix(heel,cream,egg),.91*max(egg,boot));
}

// Orbiting bog rolls with a sheet still peeling off the spindle.
vec4 tissue(vec2 p){
  vec2 q=vec2(p.x,(p.y+.391)*1.461);
  float cap=length(vec2(q.x+.24,q.y));
  float paper=length(vec2(max(abs(q.x)-.24,0.),q.y))-.444;
  float roll=contour(paper);
  float core=contour(cap-.214);
  float wave=.29*sin(vCard.z+p.y*5.4)*smoothstep(-.31,.56,p.y);
  float sheet=contour(max(abs(p.x-wave-.191)-.249,abs(p.y-.313)-.552));
  float holes=stroke(p.y-.437,.016)*step(.46,fract(p.x*12.));
  float light=.49*roll+.211*contour(.09+paper)+.247*contour(cap-.418);
  vec3 tint=mix(vec3(.393,.561,.944),vec3(1.,.99,.888),max(light,.91*sheet)*(1.-.34*holes));
  return paint(mix(tint,vec3(.247,.081,.249),core),.846*max(roll,sheet));
}

vec4 scraps(vec2 p){
  if(uWorld>12.5 && uWorld<13.5)return paint(vec3(1.,.503,.691),.82*heart(p));
  if(uWorld<14.5){
    float drop=contour(length(vec2(1.36*p.x,p.y))-.46-.28*p.y);
    vec3 tint=uWorld<12.5?vec3(1.,1.,.914):vec3(1.,.064,.147);
    return paint(tint,.783*drop);
  }
  if(uWorld<15.5){
    float d=abs(p.x-.49*p.y+.216*sign(p.y));
    float bar=max(abs(p.y)-.124,abs(p.x)-.327);
    return paint(vec3(1.,.918,.256),.94*contour(min(bar,max(d-.13,abs(p.y)-.762))));
  }
  if(uWorld<16.5){
    float flake=contour(abs(p.x)+abs(p.y*.743)-.594);
    return paint(mix(vec3(.682,.061,.016),vec3(1.,.811,.286),vCard.z),.861*flake);
  }
  return paint(vec3(1.,.849,.176),.875*contour(length(vec2(p.x*1.317,p.y))-.561));
}

vec4 tourLight(vec2 p){
  if(vCard.x<2.5)return lights(p);
  if(vCard.x>16.5)return scraps(p);
  if(uWorld<12.5)return horseshoe(p);
  if(uWorld<13.5)return weddingBand(p);
  if(uWorld<14.5)return vampire(p);
  if(uWorld<15.5)return vinyl(p);
  if(uWorld<16.5)return bootEgg(p);
  return tissue(p);
}
`;
