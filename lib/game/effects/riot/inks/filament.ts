/** Small local shader painted into a prop-sized patch. */
export const filament = `
float heart(vec2 p,float sz){
  p.y+=sqrt(abs(p.x))*sqrt(sz)*.68;
  return length(p)-sz;
}
void main(){
  vec2 p=vUV*2.-1.;
  float d=length(p);
  float a=atan(p.y,p.x+.001);
  float light=1.-smoothstep(.01,.98,d);
  float rays=pow(.5+.5*cos(11.*a+seconds*2.66),7.);
  float glow=light*(.37+.46*light+.24*rays);
  vec3 rgb=mix(vec3(1.,.41,.016),vec3(1.,.097,.47),kind);
  rgb=mix(rgb,milk,pow(light,4.));
  float blink=0.;
  for(int i=0;i<5;i++){
    float n=float(i);
    float phase=fract(n*.718+seconds*.96+salt*.22);
    vec2 q=p-vec2(sin(n*2.74+seconds*.74)*(.32+phase*.34),.14-.82*phase);
    float size=(.026+.041*kind)*sin(phase*3.1415);
    blink=max(blink,fillInk(heart(q,max(size,.0001))));
  }
  finalColor=printInk(mix(rgb,milk,blink),max(glow,blink));
}`;
