/** Small local shader painted into a prop-sized patch. */
export const foam = `
vec4 sud(vec2 p, float drift, float scale) {
  vec2 a=p*scale;
  a.y+=drift*seconds+.223*salt;
  a.x+=.12*sin(2.4*seconds+floor(a.y)*4.8);
  vec2 tile=floor(a);
  vec2 q=fract(a)-.5;
  float phase=fract(dot(tile,vec2(.383,.531))+salt);
  float b=.11+phase*.26;
  float d=length(q)-b;
  float ring=rim(d, .033);
  float shine=fillInk(length(q+b*vec2(.32,.46))-.059);
  vec3 color=mix(pool,vec3(1.,.58,.87),.5+.5*sin(11.*q.y+phase));
  color=mix(color,milk,max(.77*ring,shine));
  if(kind>.5)color=mix(color,vec3(.969,.937,.878),.78);
  return vec4(color,max(max(shine,ring),fillInk(d)*(.18+.29*phase)));
}
void main(){
  vec2 p=2.*vUV-1.;
  float mask=1.-smoothstep(.47,.98,length(p));
  vec4 a=sud(p,2.17,2.34);
  vec4 b=sud(p+.072,4.33,4.53);
  float amount=max(a.a,b.a);
  vec3 color=mix(a.rgb,b.rgb,b.a);
  finalColor=printInk(color,amount*mask);
}`;
