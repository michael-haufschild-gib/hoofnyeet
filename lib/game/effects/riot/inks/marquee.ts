/** Small local shader painted into a prop-sized patch. */
export const marquee = `
void main(){
  vec2 p=vec2(2.*vUV-1.);
  float ellipse=length(p*vec2(1.08,1.47));
  float rimA=1.-smoothstep(.47,.97,ellipse);
  // A translucent oval of velvet behind the act and a raking pool of light.
  float cone=1.-smoothstep(.72,.9,abs(p.x+.213*p.y)*(.84-.41*p.y));
  float bulb=1.-smoothstep(.57,.99,length(vec2(p.x*1.14,(p.y-.31)*10.)));
  vec3 plummy=mix(vec3(.13,.012,.19),vec3(.016,.137,.222),kind);
  float rays=cos(35.*p.x-3.*p.y+sin(seconds*.82)*2.);
  vec3 tint=plummy+vec3(.035,.011,.102)*rays*rays;
  tint+=cone*(.19+.16*p.y)*vec3(.78,.46,.16);
  tint=mix(tint,honey,bulb*.68);
  float opacity=max(rimA*.69,bulb*.63);
  finalColor=printInk(tint,opacity);
}`;
