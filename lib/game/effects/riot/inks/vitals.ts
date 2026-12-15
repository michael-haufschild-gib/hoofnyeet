/** Small local shader painted into a prop-sized patch. */
export const vitals = `
float lineHit(vec2 a, vec2 b, vec2 p){
  vec2 v=b-a;
  return length((p-a)-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
}
float trace(vec2 p){
  float d=lineHit(vec2(-.54,0.),vec2(-.22,0.),p);
  d=min(d,lineHit(vec2(-.22,0.),vec2(-.12,.105),p));
  d=min(d,lineHit(vec2(-.12,.105),vec2(-.03,-.397),p));
  d=min(d,lineHit(vec2(-.03,-.397),vec2(.057,.238),p));
  d=min(d,lineHit(vec2(.057,.238),vec2(.171,0.),p));
  return min(d,lineHit(vec2(.171,0.),vec2(.51,0.),p));
}
void main(){
  vec2 p=vUV*2.-1.;
  vec2 paper=abs(fract(9.*p+.5)-.5);
  vec3 mint=vec3(.106,1.,.683);
  float scan=fract(seconds*.94);
  float grid=fillInk(min(paper.x,paper.y)-.039);
  float silence=smoothstep(.62,.82,progress);
  float d=trace(vec2(fract(p.x-seconds+.5)-.5,p.y));
  d=mix(d,abs(p.y),silence);
  float live=1.-smoothstep(.015,.205,d);
  float mask=1.-smoothstep(.64,.975,length(p*vec2(1.,1.53)));
  vec3 tint=mix(mint,mix(scarlet,honey,mild),silence);
  float glow=fillInk(d-.023);
  vec3 shade=tint*(.13+.101*grid+.41*live);
  float opacity=.56+.39*live;
  if(kind>.5){
    float z=length(p);
    float sweep=p.y-1.88*(scan-.5);
    mask=fillInk(z-.836);
    glow=max(rim(z-.785,.019),rim(sweep,.018));
    shade=pool*(.18+.091*grid+.32*(1.-smoothstep(.0,.24,abs(sweep))));
    opacity=.69+glow*.27;
  }
  finalColor=printInk(mix(shade,milk,glow),mask*opacity);
}`;
