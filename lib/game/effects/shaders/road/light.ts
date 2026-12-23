/** Local artwork for the fourth tour. Every figure is cut out of a
 * single small card. No background copies, texture reads or noise loops. */
export const ROAD_INKS = `
vec3 cream=vec3(1.,.964,.762);
vec3 coal=vec3(.136,.073,.157);
vec3 brass=vec3(1.,.642,.116);

vec4 gleam(vec2 p,float phase){
  float glow=1.-smoothstep(.01,.91,length(p));
  return paint(cream,(.23*glow+.74*glint(p))*(.33+.67*phase));
}

vec4 cardiogram(vec2 p,float phase){
  float spike=max(.0,1.-7.*abs(p.x));
  float dip=max(.0,1.-6.*abs(p.x-.212));
  float pulse=stroke(p.y+.397*spike-.224*dip,.056);
  float scan=fract(phase*.159155-.5*p.x);
  return paint(cream,pulse*(.343+.647*(1.-scan))*(1.-p.x*p.x));
}

// Frozen breath rolls to the left from the toe. At the wake, two strands
// rise from the plate of beans under the bell.
vec4 vapour(vec2 p,float phase,bool cold){
  vec2 q=cold?p.yx:p;
  float bend=.231*sin(phase+4.*q.y)+.067*sin(phase*2.+7.*q.y);
  float wisp=stroke(q.x-bend+.21,.087);
  float curl=stroke(q.x+.51*bend-.24,.061);
  float air=1.-smoothstep(.09,.61,abs(q.x-.5*bend));
  vec3 tint=cold?vec3(.842,1.,1.):vec3(1.,.801,.363);
  return paint(tint,(.22*air+.329*wisp+.31*curl)*(1.-q.y*q.y));
}

vec4 flume(vec2 p,float i,float phase){
  if(i>.5){
    float radius=length(p);
    float wake=stroke(radius-.774,.058);
    float spray=.56*stroke(radius-.539,.043);
    return paint(vec3(.815,1.,.97),max(wake,spray)*(.84-.59*phase));
  }
  float level=p.y-.411*p.x*p.x+.148;
  float lip=1.-smoothstep(.21,.779,abs(level));
  float jet=sin(p.x*10.-phase+1.29*sin(9.*level));
  float froth=smoothstep(-.02,.77,jet);
  return paint(mix(vec3(.019,.886,.932),vec3(.93,1.,1.),froth),
               (.236+.612*froth)*lip*(1.-p.x*p.x));
}

vec4 serenade(vec2 p,float i,float phase){
  if(i<.5){
    float x=abs(p.x);
    float top=length(vec2(x-.324,min(.0,p.y+.241)))-.362;
    float shape=max(top,x+.83*p.y-.619);
    float beat=stroke(shape,.041);
    float glow=1.-smoothstep(.08,.31,abs(shape));
    return paint(mix(vec3(1.,.107,.23),cream,beat),(.29*glow+.55*beat)*(.33+.67*phase));
  }
  if(i<1.5)return gleam(p,phase);
  float wave=stroke(length(p)-.798,.047);
  return paint(cream,wave*smoothstep(.03,.67,-p.y));
}

vec4 chamber(vec2 p,float i,float phase){
  if(i>1.5){
    float shaft=1.-smoothstep(.037,.62+.318*p.y,abs(p.x));
    float light=.71+.24*sin(phase+9.*p.x);
    return paint(cream,.44*shaft*light*(1.-p.y*p.y));
  }
  float x=p.x+.034*sin(phase+4.*p.y);
  float jet=sin(11.*p.y-phase+.71*sin(13.*x));
  float veil=1.-smoothstep(.19,.523+.214*p.y,abs(x));
  float streak=smoothstep(.067,.893,jet);
  return paint(mix(vec3(.099,.773,.672),vec3(.803,1.,.891),streak),
               (.21+.541*streak)*veil*(1.-p.y*p.y));
}

vec4 softBoiled(vec2 p,float i,float phase){
  if(i>1.5)return gleam(p,phase);
  if(i>.5){
    float aura=1.-smoothstep(.17,.983,length(p));
    return paint(vec3(1.,.693,.064),aura*(.154+.473*phase));
  }
  float yolk=1.-smoothstep(.084,.543,abs(p.x+.158*sin(phase+4.*p.y)));
  float drip=smoothstep(-.71,.702,sin(phase-6.*p.y));
  return paint(mix(brass,cream,drip),yolk*(.259+.671*drip)*(1.-p.y*p.y));
}

vec4 lights(vec2 p){
  float i=vCard.x, phase=vCard.z;
  if(uWorld<18.5){
    if(i<.5)return cardiogram(p,phase);
    if(i<1.5)return vapour(p,phase,true);
    return gleam(p,phase);
  }
  if(uWorld<19.5)return flume(p,i,phase);
  if(uWorld<20.5)return serenade(p,i,phase);
  if(uWorld<21.5)return chamber(p,i,phase);
  if(uWorld<22.5){
    if(i<.5)return vapour(p,phase,false);
    if(i<1.5)return gleam(p,phase);
    float eye=contour(length(vec2(abs(p.x)-.42,.61*p.y))-.16);
    return paint(vec3(1.,.27,.031),eye*phase);
  }
  return softBoiled(p,i,phase);
}

vec4 tagged(vec2 p){
  vec2 q=vec2(abs(p.x),p.y-.146);
  float cut=max(q.x-q.y-1.016,max(q.x-.651,abs(q.y)-.683));
  float tag=contour(cut);
  float string=stroke(p.x-.22*vCard.z*(p.y+.291),.046)*contour(p.y+.263);
  float hole=contour(length(p+vec2(0.,.294))-.122);
  vec2 t=abs(vec2(.746*p.x,p.y-.169));
  float crossed=contour(max(max(t.x,t.y)-.207,abs(t.x-t.y)-.084));
  float line=contour(max(q.x-.351,abs(p.y-.534)-.047));
  vec3 stock=mix(vec3(1.,.773,.414),vec3(.311,.817,.993),step(.58,vCard.y));
  vec3 paper=mix(stock,cream,.767*smoothstep(.0,.861,.25-p.y-.47*p.x));
  vec3 label=mix(coal,paper,contour(cut+.108)*(1.-max(hole,line)));
  return paint(mix(label,vec3(.797,.038,.178),crossed),.951*max(tag,string));
}

vec4 duck(vec2 p){
  vec2 q=p+vec2(.051,.059*vCard.z);
  float head=length(q+vec2(.201,.306))-.327;
  float chest=length(vec2(q.x-.072,1.477*(q.y-.121)))-.52;
  float tail=length(vec2(q.x-.508,1.64*(q.y-.039)+.994*(q.x-.51)))-.241;
  float shape=min(head,min(chest,tail));
  float bill=contour(length(vec2(q.x+.535,(q.y+.248)*2.133))-.216);
  float eye=contour(length(q+vec2(.28,.362))-.069);
  vec2 t=vec2(p.x,3.776*(p.y-.433+.063*p.x*p.x));
  float ring=length(t)-.772;
  float shine=contour(max(abs(t.x+.372)-.167,abs(t.y+.276)-.102));
  vec3 down=mix(coal,mix(brass,cream,.723*smoothstep(.0,.604,-q.y)),
                contour(shape+.087)*(1.-eye));
  vec3 pink=mix(vec3(.686,.016,.226),vec3(1.,.347,.471),smoothstep(-.59,.426,-t.y));
  vec3 vinyl=mix(pink,cream,shine);
  vec3 toy=mix(down,vec3(1.,.377,.061),bill);
  return paint(mix(toy,vinyl,contour(ring)),max(max(contour(shape),bill),contour(ring)));
}

vec4 plume(vec2 p){
  float x=p.x-.217*p.y*p.y-.057*vCard.z;
  float nib=abs(x);
  float width=.571-.766*(p.y+.086)*(p.y+.086);
  float barb=abs(fract(3.18*(p.y-.491*nib)+.24*step(.0,x))-.5);
  float notch=.211*(1.-smoothstep(.0,.193,barb));
  float vane=contour(nib-width+notch);
  float shaft=stroke(x,.047)*contour(abs(p.y)-.851);
  vec3 tint=mix(vec3(.946,.168,.321),vec3(.102,.871,.813),step(.39,vCard.y));
  vec3 velvet=mix(vec3(.211,.047,.332),tint,.216+.784*step(.0,x));
  vec3 tip=mix(velvet,cream,smoothstep(.353,.691,-p.y));
  return paint(mix(tip,brass,shaft),max(.963*vane,shaft));
}

vec4 heir(vec2 p){
  float x=p.x-.183*vCard.z*smoothstep(-.17,.601,p.y);
  float skull=length(vec2(x,min(.0,p.y+.159)))-.589;
  float hem=p.y-.553-.128*cos(12.*x+vCard.z);
  float sheet=max(skull,hem);
  float eyes=contour(length(vec2(abs(x)-.267,.677*(p.y+.193)))-.094);
  float gape=contour(length(vec2(x,(p.y-.139)*1.26))-.11-.071*vCard.z);
  float face=1.-max(eyes,gape);
  float light=smoothstep(-.21,.62,.315-p.y-.393*x);
  vec3 silk=mix(vec3(.131,.747,.735),vec3(.961,1.,.909),light);
  vec3 tint=mix(vec3(.147,.104,.255),silk,face*contour(sheet+.086));
  return paint(tint,contour(sheet)*(.848-.183*p.y));
}

vec4 stetson(vec2 p){
  float pinch=max(.0,.134-.514*abs(p.x));
  float crown=max(abs(p.x)-.471-.126*p.y,max(-p.y-.638+pinch,p.y-.249));
  float brim=length(vec2(p.x,4.832*(p.y-.294+.338*p.x*p.x)))-.873;
  float hat=min(crown,brim);
  float ribbon=contour(abs(p.y-.047)-.105)*contour(crown);
  float buckle=contour(max(abs(p.x-.086)-.096,abs(p.y-.052)-.081));
  vec3 felt=mix(vec3(.661,.265,.091),brass,step(.55,vCard.y));
  felt*=.746+.254*smoothstep(-.312,.414,-p.y-.437*p.x);
  felt=mix(felt,cream,.513*contour(brim+.153)*smoothstep(.031,.421,p.y));
  vec3 band=mix(vec3(.74,.043,.095),cream,buckle);
  vec3 tint=mix(felt,band,ribbon);
  return paint(mix(coal,tint,contour(hat+.104)),contour(hat));
}

vec4 omelette(vec2 p){
  vec2 q=vec2(2.*(p.x-.391),p.y+.037*vCard.z);
  float white=length(q)-.704+.067*sin(5.*q.x+vCard.z)*sin(7.*q.y);
  float yolk=contour(length(q)-.411);
  float shine=contour(length(q+vec2(.124,.181))-.125);
  float drift=.067*sin(p.x*6.+vCard.z);
  float trails=stroke(abs(p.y-drift)-.201,.089);
  float streak=trails*(1.-smoothstep(.21,.936,abs(p.x)));
  vec3 orange=mix(vec3(1.,.274,.018),brass,smoothstep(-.31,.14,-q.y-.38*q.x));
  vec3 sunny=mix(vec3(1.,.989,.911),orange,yolk*(1.-shine));
  float egg=contour(white);
  return paint(mix(brass,sunny,egg),max(egg,.829*streak));
}

vec4 specks(vec2 p){
  vec2 q=abs(p);
  if(uWorld<18.5){
    float spoke=min(q.x,abs(.5*q.x-.866*q.y));
    return paint(vec3(.944,1.,1.),stroke(spoke,.088)*contour(length(p)-.781));
  }
  if(uWorld<19.5){
    float sheen=contour(length(p+vec2(.31,.282))-.151);
    return paint(vec3(.897,1.,.996),max(sheen,.85*stroke(length(p)-.593,.089)));
  }
  if(uWorld<20.5){
    float wing=p.y+.473*q.x*vCard.z+.864*q.x*(.869-q.x);
    return paint(coal,stroke(wing,.123)*contour(q.x-.823));
  }
  if(uWorld<21.5)return paint(cream,contour(q.x*1.34+q.y-.762));
  if(uWorld<22.5){
    float shell=contour(max(q.x-.39,q.y-.691));
    return paint(mix(brass,coal,step(.331,p.y)),shell);
  }
  return paint(cream,glint(p));
}

vec4 tourLight(vec2 p){
  if(vCard.x<2.5)return lights(p);
  if(vCard.x>16.5)return specks(p);
  if(uWorld<18.5)return tagged(p);
  if(uWorld<19.5)return duck(p);
  if(uWorld<20.5)return plume(p);
  if(uWorld<21.5)return heir(p);
  if(uWorld<22.5)return stetson(p);
  return omelette(p);
}
`;
