/** Small local shader painted into a prop-sized patch. */
export const plasma = `
float clot(float other,vec2 p,float r){
 float drop=length(p)-r;
 float k=max(0.,.088-abs(other-drop));
 return min(drop,other)-k*k*2.84;
}
vec3 enamel(vec2 q,float dist,float liq,float flash){
 float top=1.-smoothstep(-.16,.28,q.y);
 vec3 red=mix(vec3(.57,.006,.099),vec3(1.,.018,.13),top);
 red+=vec3(.13,.08,.079)*smoothstep(-.19,.0,dist);
 float rimLight=1.-smoothstep(.012,.072,abs(liq-.049));
 red=mix(red,vec3(1.,.87,.78),rimLight*flash);
 red=mix(red,raisin,smoothstep(-.026-edge,-.024+edge,dist));
 return red;
}
void main(){
 vec2 p=2.*vUV-1.;
 float t=progress;
 float bloom=smoothstep(0.,.28,t);
 float cage=1.-smoothstep(.23,.94,t);
 float travel=.14+.78*sqrt(t);
 float dist=length(p)-mix(.29,-.052,bloom);
 float glint=-dist;
 vec2 tip=p;
 if(kind<.5){
   // A swelling sphere full of squirming cells.
   float a=1.-.067*cos(seconds*32.);
   vec2 q=p*vec2(a,1./a);
   dist=length(q)-.821;
   glint=-dist;
   for(int i=0;i<7;i++){
     float f=float(i);
     vec2 m=spin(vec2(.39+.128*sin(17.*seconds+f),0.),f*2.4+2.*seconds);
     vec2 z=(q-m)*vec2(1.,1.56);
     glint+=.079*(1.-smoothstep(.01,.063,abs(length(z)-.118)));
   }
 }else{
   for(int i=0;i<9;i++){
    float f=float(i);
    vec2 dir=spin(vec2(1.,0.),f*2.399+salt*5.);
    vec2 z=p-dir*travel*(.486+.307*cos(f*5.+salt));
    z.y-=.71*t*t-.16*t;
    float r=(.161+.079*cos(3.*f+salt*37.))*cage;
    if(length(z)-r<dist)tip=z;
    dist=clot(dist,z,r);
    glint=-dist;
   }
 }
 float cover=fillInk(dist)*(1.-smoothstep(.87,1.,max(abs(p.x),abs(p.y))));
 vec3 paint=enamel(tip,dist,glint,1.-smoothstep(-.036,.016,tip.y+tip.x*.469));
 float gleam=1.-smoothstep(.28,.39,length(p*vec2(1.22,1.4)+vec2(.31,.422)));
 if(kind<.5)paint+=vec3(.5,.22,.18)*(gleam+.29*abs(sin(glint*52.)));
 finalColor=printInk(paint,cover);
}`;
