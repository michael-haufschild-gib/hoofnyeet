/** Small local shader painted into a prop-sized patch. */
export const transit = `
void main(){
  vec2 q=2.*vUV-1.;
  float local=seconds*(kind<.5?1.:-1.);
  float r=length(q);
  float a=atan(q.y,q.x+.0001);
  float phase=local*3.;
  float gate=sin(progress*3.141592);
  float dial=.598+.097*gate;
  float tick=abs(fract((a+phase*.5)*5.73)-.5);
  float skew=.018*sin(a*7.-phase*3.+salt);
  float inner=rim(r-dial+skew,.069);
  float outer=rim(r-dial-.109-skew,.018);
  float marks=fillInk(max(abs(r-dial-.051)-.137,tick-.064));
  float whirl=fract((a*3./6.283185)+local*2.+r*r*4.);
  float current=fillInk(abs(whirl-.5)-.083)*fillInk(r-dial+.11);
  float gateFace=fillInk(r-dial+.021);
  vec3 pigment=mix(pool,vec3(.952,.102,.729),step(.5,kind));
  vec3 tint=mix(raisin,pigment,max(inner,max(outer,current*.46)));
  tint=mix(tint,milk,max(marks,rim(r-dial+skew,.017)));
  float alpha=max(max(inner,outer),max(marks,.83*gateFace));
  finalColor=printInk(tint,alpha*smoothstep(.0,.46,gate));
}`;
