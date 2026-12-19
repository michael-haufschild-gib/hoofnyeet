/** A single pass through the current scene, in screen fractions relative
 * to the shorter dimension. Fray stays attached to paper when seeking. */
export const DETONATION = `
in vec4 vFilterSize;
in vec2 vFilterCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec4 uBlast;
uniform float uScale;
uniform float uMint;
uniform sampler2D uVisitor;
uniform vec4 uGuest;
// U origin, U span, impact recoil, horizontal placement.
uniform vec4 uCell;
uniform vec4 uPaper;

float fray(vec2 p) {
  vec2 q = floor(p);
  vec2 f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(q),hash(q+vec2(1.,0.)),f.x),
             mix(hash(q+vec2(0.,1.)),hash(q+vec2(1.)),f.x),f.y);
}

// Behind the canvas is the next flat. This room and the torn screen
// use the same texture pass. No screenshot, ping-pong buffer or CPU copy.
vec3 tiles(vec2 p,float t,float beam){
  vec2 tile=p*8.;
  vec2 centre=fract(tile)-.5;
  float bevel=1.-smoothstep(.465,.503,max(abs(centre.x),abs(centre.y)));
  float grout=1.-smoothstep(.446,.47,max(abs(centre.x),abs(centre.y)));
  float ceramic=mod(floor(tile.x)+floor(tile.y),2.);
  vec3 sea=mix(vec3(.11,.73,.74),vec3(.63,.32,.74),uGuest.w);
  vec3 wall=mix(vec3(.24,.059,.183),sea,bevel);
  wall+=vec3(.34,.22,.13)*grout*(.52+.47*ceramic-.42*centre.y);
  float rays=0.;
  if(uScale>.5 && beam>.21)rays=smoothstep(.93,.98,sin(atan(p.y,p.x+.0001)*21.+t*2.3));
  return mix(wall,vec3(1.,.89,.41),rays*.47*smoothstep(.21,.69,beam));
}

// On a challenge the target is pasted directly behind the wall.
// Tear off the tiles to reveal the opponent in a prizefight poster.
vec3 poster(vec2 spoke,float t){
  vec3 paper=mix(vec3(1.,.83,.4),uPaper.rgb,min(1.,length(spoke)*2.1));
  float ray=sin(atan(spoke.y,spoke.x+.0001)*17.-t*4.);
  return mix(paper,vec3(1.,.96,.79),.45*smoothstep(-.08,.08,ray)+.26*abs(uCell.z));
}
vec3 nextDoor(vec2 p,float t,float edge) {
  bool duel=uCell.y<.5;
  float beam=length(p);
  vec2 centre=duel ? vec2(uCell.w,uPaper.w) : vec2(0.);
  vec3 wall=duel ? poster(p-centre,t) : tiles(p,t,beam);
  float shade=1.-smoothstep(0.,.20,edge);
  wall*=.7+.42*(1.-smoothstep(.2,.9,beam))-.54*shade;
  // The person behind the wallpaper gets exactly one startled bounce.
  vec2 delta=p-centre-vec2(0.,uGuest.y);
  if(duel) {
    delta*=vec2(1.-.17*uCell.z,1.+.24*uCell.z);
  }
  vec2 q=mat2(1.,uGuest.z,-uGuest.z,1.)*delta/uGuest.x+.5;
  vec2 cell=clamp(q,vec2(.003),vec2(.997));
  cell.x=cell.x*uCell.y+uCell.x;
  vec4 visitor=texture(uVisitor,cell);
  vec2 floorShadow=(p-centre-vec2(0.,.271))*vec2(3.35,28.);
  wall*=1.-.4*(1.-smoothstep(.28,1.,length(floorShadow)));
  return wall*(1.-visitor.a)+visitor.rgb;
}
void main(){
  vec2 uv=vFilterCoord;
  vec2 span=vFilterSize.xy/min(vFilterSize.x,vFilterSize.y);
  float age=uBlast.z;
  vec2 o=uv-uBlast.xy;
  vec2 p=o*span;
  float r=length(p);
  vec2 dir=p/max(.002,r);
  float rho=length(o*vec2(1.,.94));
  vec2 sheet=p+vec2(uBlast.w,0.);
  float edges=fray(13.*sheet)+.22;
  if(uScale>.5)edges+=.42*(fray(41.*sheet)-.5);
  float tear=(edges-.68)*.109;
  // A compressed wave travels to the edge, followed by the torn film.
  float wave=smoothstep(0.,.46,age);
  float hit=smoothstep(.0,.08,age)*(1.-smoothstep(.45,.62,age));
  float rim=rho-(.79*wave-.025);
  float energy=(1.-smoothstep(0.,.161,abs(rim)))*hit;
  float bulge=(.274*energy+.033*hit)*sin(rim*21.-.69);
  float radius=.625*smoothstep(.085,.489,age)-.095;
  float opening=rho-radius+tear;
  float stripY=uv.y+.152-1.42*smoothstep(.785,1.283,age)+tear*.64+.034*dir.x;
  float margin=min(-opening,stripY);
  if(margin>.0){
    finalColor=vec4(nextDoor((uv-.5)*span,age,margin),1.);
    return;
  }
  float cap=smoothstep(.012,.16,age)*(1.-smoothstep(1.235,1.5,age));
  float singe=(1.-smoothstep(.0,.038,abs(margin)))*cap;
  float seam=(1.-smoothstep(.006,.014,abs(margin)))*cap;
  // Printed face curls away from a cream paper edge. On return the replacement
  // print feeds down the screen and slaps flat once the tab has caught.
  float roll=(1.-smoothstep(.0,.128,abs(margin)))*cap;
  float reseal=step(stripY,-opening);
  vec2 drag=mix(dir,vec2(.12,1.),reseal);
  vec2 jolt=vec2(.02,-.031)*sin((age-1.11)*17.)*smoothstep(1.11,1.23,age)*(1.-smoothstep(1.25,1.5,age));
  vec2 displaced=uv + (dir*bulge + drag*(.057*roll)+jolt)/span;
  vec2 tr=vFilterSize.xy*vFilterSize.zw;
  vec2 sampleUV=displaced*tr;
  vec4 source=texture(uTexture,clamp(sampleUV,uInputClamp.xy,uInputClamp.zw));
  float heat=energy*.83+.47*roll;
  if (uScale>.8 && heat>.03) {
    vec2 split=dir*(.014*heat)*tr/span;
    source.r=texture(uTexture,clamp(sampleUV+split,uInputClamp.xy,uInputClamp.zw)).r;
    source.b=texture(uTexture,clamp(sampleUV-split,uInputClamp.xy,uInputClamp.zw)).b;
  }
  vec3 paper=vec3(1.,.963,.714);
  vec3 fire=mix(vec3(1.,.313,.024),vec3(.313,1.,.726),uMint);
  vec3 soot=vec3(.18,.024,.117);
  float t=smoothstep(.08,.43,rho);
  vec3 col=source.rgb;
  float trail=max(.0,1.-smoothstep(.09,.52,age));
  float luminous=dot(col,vec3(.23,.63,.14));
  vec3 negative=mix(soot,paper,1.-smoothstep(.36,.64,luminous));
  col=mix(col,negative,smoothstep(.02,.145,age)*trail*(1.-.25*t));
  col+=fire*(.53*energy);
  col=mix(col,soot,.67*roll);
  col=mix(col,mix(fire,paper,reseal),singe);
  col=mix(col,mix(paper,soot,reseal),seam);
  finalColor=vec4(clamp(col,0.,1.),1.);
}`;
