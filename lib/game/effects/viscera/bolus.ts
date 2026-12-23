/** A gulp moves down the actual folds. It looks back just before passing
 * the stomach. Inputs are segment distance and the normalised cross section. */
export const bolus = `
in vec2 vUV;
in vec4 vColor;
uniform vec4 uMeal;
uniform vec4 uLining;
out vec4 finalColor;

float dab(vec2 p,float r) {
 float w=uMeal.y;
 return 1.-smoothstep(r-w,r+w,length(p));
}
void main(){
 float age=uMeal.x;
 float edge=uMeal.y;
 float along=vUV.x;
 float cycle=fract(age*.66+.27*uMeal.z);
 float gulpx=(along-cycle*1.44+.22)*10.;
 float squeeze=1.-smoothstep(.0,1.46,abs(gulpx));
 float fold=along*45.-age*8.5;
 float groove=sin(fold)+.45*cos(2.*fold);
 float radius=.48+.041*groove+.033*cos(fold*.67)+.27*squeeze;
 float mode=uMeal.w;
 float cells=along*uLining.w;
 float offset=2.*fract(cells)-1.;
 float joint=abs(offset);
 float y=vUV.y*2.-1.;
 if(mode>0.5){
   // Keep the joins fixed to the mesh, even while the traveling bulge
   // squashes them. In particular the eyes must never skate along the cord.
   radius=.55+.14*squeeze+.03*groove;
   if(mode<1.5) radius+=.19*(1.-2.*joint);
   else if(mode<3.5) radius=.17+.57*sqrt(max(0.,1.-joint*joint))+.1*squeeze;
   else if(mode<4.5) radius+=.072*sin(cells*6.28);
   else if(mode<5.5) radius+=.14-.18*smoothstep(.5,1.,joint);
   else radius+=.34*fract(cells*5.+.1*sin(fold));
 }
 float p=y/radius;
 float lip=abs(p);
 float shade=.5+.5*smoothstep(-.03,.91,p);
 vec3 jam=mix(vec3(.68,.012,.156),vec3(1.,.27,.48),shade);
 jam+=vec3(.147,.06,.051)*groove;
 vec3 ink=vec3(.181,.006,.094);
 float vein=abs(p+.36+.11*sin(21.*along+sin(fold*2.))+.08*cos(46.*along));
 jam=mix(jam,vec3(.6,.015,.125),.36*(1.-smoothstep(.025,.16,vein)));
 float gleam=(1.-smoothstep(.052,.235,abs(p-.51)))*(.68+.31*cos(fold+.26));
 if(mode>0.5){
   jam=uLining.rgb*(.64+.44*shade+.064*groove);
   if(mode<1.5){
     jam*=1.-.6*smoothstep(.2,.96,joint);
   }else if(mode<2.5){
     vec2 gaze=vec2(offset-.18*cos(age*4.),y-.10*sin(fold*.2));
     jam=mix(jam,ink,dab(gaze,.42));
     jam=mix(jam,vec3(.53,.92,.96),dab(gaze,.31));
     jam=mix(jam,ink,dab(gaze,.25));
     jam=mix(jam,vec3(1.),dab(gaze+vec2(.12,.16),.14));
   }else if(mode<3.5){
     jam*=1.-.53*smoothstep(.65,.96,joint);
   }else if(mode<4.5){
     float rib=abs(fract(cells-.25*p)-.5);
     jam=mix(jam,ink,.86*smoothstep(.18,.27,rib));
   }else if(mode<5.5){
     jam=mix(jam,ink,.92*smoothstep(.62,.86,joint));
   }else{
     vec3 confetti=vec3(.58)+.42*cos(vec3(0.,2.,4.)+floor(5.*cells)*2.2);
     jam=mix(jam,confetti,.76*step(1.5,uLining.w));
   }
 }
 jam=mix(jam,vec3(1.,.97,.79),gleam);
 vec2 look=vec2(gulpx,p*.72);
 look.x=abs(look.x)-.233;
 float awake=(1.-step(1.5,mode)*step(mode,2.5))*smoothstep(.02,.11,cycle)*(1.-smoothstep(.76,.91,cycle));
 jam=mix(jam,ink,dab(look,.248)*awake);
 jam=mix(jam,vec3(1.,.969,.84),dab(look,.174)*awake);
 jam=mix(jam,ink,dab(look+vec2(.066,.042),.10)*awake);
 vec3 tube=mix(jam,ink,smoothstep(.69,.77+edge,lip));
 float coverage=1.-smoothstep(1.-edge,1.+edge,lip);
 finalColor=vec4(tube*coverage,coverage)*vColor;
}`;
