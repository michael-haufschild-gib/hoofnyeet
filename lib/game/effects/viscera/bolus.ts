/** A gulp moves down the actual folds. It looks back just before passing
 * the stomach. Inputs are segment distance and the normalised cross section. */
export const bolus = `
in vec2 vUV;
in vec4 vColor;
uniform vec4 uMeal;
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
 float p=(vUV.y*2.-1.)/radius;
 float lip=abs(p);
 float shade=.5+.5*smoothstep(-.03,.91,p);
 vec3 jam=mix(vec3(.68,.012,.156),vec3(1.,.27,.48),shade);
 jam+=vec3(.147,.06,.051)*groove;
 vec3 ink=vec3(.181,.006,.094);
 float vein=abs(p+.36+.11*sin(21.*along+sin(fold*2.))+.08*cos(46.*along));
 jam=mix(jam,vec3(.6,.015,.125),.36*(1.-smoothstep(.025,.16,vein)));
 float gleam=(1.-smoothstep(.052,.235,abs(p-.51)))*(.68+.31*cos(fold+.26));
 jam=mix(jam,vec3(1.,.97,.79),gleam);
 vec2 look=vec2(gulpx,p*.72);
 look.x=abs(look.x)-.233;
 float awake=smoothstep(.02,.11,cycle)*(1.-smoothstep(.76,.91,cycle));
 jam=mix(jam,ink,dab(look,.248)*awake);
 jam=mix(jam,vec3(1.,.969,.84),dab(look,.174)*awake);
 jam=mix(jam,ink,dab(look+vec2(.066,.042),.10)*awake);
 vec3 tube=mix(jam,ink,smoothstep(.69,.77+edge,lip));
 float coverage=1.-smoothstep(1.-edge,1.+edge,lip);
 finalColor=vec4(tube*coverage,coverage)*vColor;
}`;
