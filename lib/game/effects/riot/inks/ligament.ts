/** Small local shader painted into a prop-sized patch. */
export const ligament = `
float sacs(vec2 p) {
  float t=seconds*13.+salt*7.;
  float s=sin(3.14159*p.x);
  float y=s*(.56*kind+(.161+.14*kind)*sin(12.57*p.x-t*.47));
  float ridge=.71+.115*sin(p.x*34.-t)+.103*pow(abs(cos(p.x*23.4+t*.13)),.8);
  return (p.y-y)/max(.061,pulse*ridge);
}
void main(){
  vec2 p=vec2(vUV.x,2.*vUV.y-1.);
  float aspect=uPalette.w;
  float q=sacs(p);
  float section=34.*p.x-13.*seconds-salt*7.;
  float cap=abs(q);
  float shine=1.-smoothstep(.02,.21,abs(q+.44));
  float side=1.-smoothstep(.29,.87,q);
  vec3 red=mix(vec3(.73,.008,.112),vec3(1.,.51,.62),side);
  red=mix(red,vec3(1.,.154,.353),.33+.19*cos(section));
  red=mix(red,milk,.72*shine*(.8+.2*cos(section)));
  vec3 color=mix(raisin,red,1.-smoothstep(.79,.935,cap));
  float cover=1.-smoothstep(1.-edge/pulse,1.+edge/pulse,cap);
  vec2 bead=vec2(fract(p.x*5.-.5)-.5,0.);
  float n=floor(p.x*5.-.5);
  float fall=fract(seconds*2.05+salt+n*.371);
  float x=(n+1.)*.2;
  float mid=sin(3.14159*x)*(.56*kind+(.161+.14*kind)*sin(12.57*x-seconds*6.11-salt*3.29));
  bead.x*=aspect*.2;
  bead.y=p.y-mid-pulse*.78-fall*fall*1.87;
  float dotInk=fillInk(length(bead)-pulse*.41*(1.-fall));
  finalColor=printInk(mix(color,scarlet,dotInk),max(cover,dotInk));
}`;
