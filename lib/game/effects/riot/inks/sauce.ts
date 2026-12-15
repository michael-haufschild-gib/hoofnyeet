/** Small local shader painted into a prop-sized patch. */
export const sauce = `
float fondue(vec2 uv){
  float x=uv.x;
  float t=seconds;
  float y=uv.y+.116*cos(7.*x+4.*t)+.082*sin(4.*t-11.*x);
  float top=-.151-y;
  float bottom=y-.266;
  for(int i=0;i<6;i++){
    float f=float(i);
    float tip=-.65+.269*f+.023*sin(2.*f+t*13.);
    float z=fract(1.51*t+f*.36+salt);
    float lengthwise=.63*z*z;
    vec2 p=vec2(x-tip,y-.124);
    float r=.081-.036*z;
    float rope=length(p-vec2(0.,clamp(p.y,0.,lengthwise)))-r;
    float drop=length(p-vec2(0.,lengthwise))-.102;
    bottom=min(bottom,min(rope,drop));
  }
  float dist=max(max(bottom,top),abs(x)-.814+.09*y*y);
  for(int i=0;i<5;i++){
    float f=float(i);
    dist=max(dist,.062+.028*sin(8.*t+f*4.)-length(vec2(x+.621-.296*f,y-.02-.083*cos(f*2.16+t*5.))));
  }
  return dist;
}
float jet(vec2 p) {
  float along=.5-.5*p.x;
  float s=seconds;
  float d=p.y-.566*along*along+.345*sin(3.142*along)
       -.142*sin(12.*along-21.*s)*sin(3.14*along);
  float pressure=.053+.029*sin(27.*along-44.*s)+along*.053;
  float tip=smoothstep(0.,.28,progress);
  return max(abs(d)-pressure,max(along-tip,-along+.046));
}
void main(){
 vec2 p=2.*vUV-1.;
 float d;
 vec3 sauceBase;
 if(kind<.5){
   d=fondue(p);
   sauceBase=vec3(1.,.49,.031);
 }else{
   d=jet(p);
   sauceBase=vec3(.926,.014,.11);
 }
 float hot=smoothstep(.23,.9,.5-.39*p.y+.188*cos(13.*p.x+seconds*8.));
 vec3 c=mix(sauceBase,honey,hot*(kind>.5?.34:1.));
 c=mix(c,milk,.81*rim(d+.056,.011)*hot);
 c=mix(raisin,c,fillInk(d+.022));
 finalColor=printInk(c,fillInk(d)*(1.-smoothstep(.86,.994,max(abs(p.x),abs(p.y)))));
}`;
