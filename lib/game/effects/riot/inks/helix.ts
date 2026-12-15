/** Small local shader painted into a prop-sized patch. */
export const helix = `
void main(){
  vec2 p=2.*vUV-1.;
  float tap=sin(3.141592*progress);
  p.x+=.068*cos(5.*p.y-7.*seconds);
  float theta=p.y*6.+seconds*8.+salt;
  float depth=cos(theta);
  float arc=.455*sin(theta);
  float cells=fract(p.y*6.+2.7*seconds)-.5;
  float tubeA=length(vec2(p.x-arc,cells*.19)*vec2(.92,.95))-.082-depth*.028;
  float tubeB=length(vec2(p.x+arc,cells*.19)*vec2(.92,.95))-.082+depth*.028;
  float small=max(abs(p.x)-abs(arc),abs(cells)*.19-.022);
  vec3 c=mix(honey,milk,fillInk(abs(cells)-.067));
  float below=mix(tubeA,tubeB,step(.0,depth));
  c=mix(c,mix(pool,scarlet,step(.0,depth)),fillInk(below));
  float above=mix(tubeB,tubeA,step(.0,depth));
  c=mix(c,raisin,fillInk(above-.016));
  c=mix(c,mix(scarlet,pool,step(.0,depth)),fillInk(above));
  c=mix(c,milk,fillInk(above+.057));
  float d=min(small,min(tubeA,tubeB));
  float show=(1.-smoothstep(.74,.982,abs(p.y)))*smoothstep(0.,.39,tap);
  finalColor=printInk(mix(raisin,c,fillInk(d)),fillInk(d-.018)*show);
}`;
