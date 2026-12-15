/** Small local shader painted into a prop-sized patch. */
export const retina = `
vec4 pupil(vec2 p) {
  float a=atan(p.x,1.36-p.y);
  float radius=length(vec2(p.x,p.y-1.36));
  float band=(a/1.42+.5)*9.;
  float feather=floor(band);
  float local=fract(band)-.5;
  float reach=.024*sin(18.*seconds+feather);
  vec2 pp=vec2(local*.58,radius-1.16-reach);
  float dist=length(pp*vec2(1.36,.37))-.187;
  float stripe=.05*cos(radius*104.-abs(pp.x)*38.);
  float pearl=.5+.5*sin(a*8.+5.*seconds);
  vec3 tint=mix(vec3(.006,.23,.32),vec3(.18,.99,.68),.18+pearl*.67+stripe);
  vec2 q=(pp-vec2(0.,.127))*vec2(1.,.81);
  vec2 look=vec2(.029*sin(feather+11.*seconds),.04*cos(feather*.3+9.*seconds));
  float iris=length(q-look);
  tint=mix(tint,raisin,fillInk(length(q)-.128));
  tint=mix(tint,milk,fillInk(length(q)-.108));
  tint=mix(tint,pool,fillInk(iris-.078));
  tint=mix(tint,raisin,fillInk(iris-.049));
  tint=mix(tint,vec3(1.),fillInk(length(q-look+vec2(.024,-.029))-.016));
  float fall=1.-smoothstep(.84,.993,max(abs(p.x),abs(p.y)));
  float gone=smoothstep(.56,.78,progress);
  return printInk(mix(raisin,tint,fillInk(dist+.021)),fillInk(dist)*fall*(1.-gone));
}
void main(){
  vec2 p=2.*vUV-1.;
  finalColor=pupil(p);
}`;
