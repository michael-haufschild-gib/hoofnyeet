import { Mesh } from 'pixi.js';
import { proceduralProgram, SceneShader } from './procedural-program';
import { SCENE_MESH_VERTEX, unitMeshQuad } from './scene-mesh';

// Work in multiples of the spill diameter, not device pixels. A twenty-pixel
// spark and the sweeping theatre version can run from the same GL program.
const RAY = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uArc;
uniform float uDetail;
float stripe(float inner,float outer,float r){
  return 1.-smoothstep(inner,outer,abs(r));
}
float strike(vec2 p, float t){
  float dist=length(p);
  vec2 q=abs(p);
  float crossLight=stripe(.0,.039,min(q.x,q.y)) * stripe(.06,.46,dist);
  float diagonal=stripe(.0,.024,q.x-q.y) * stripe(.06,.31,dist);
  float touch=stripe(.064,.158,dist+.055*sin(t*16.));
  return max(touch,max(crossLight,diagonal));
}
void main(){
  float span=uArc.x;
  float t=uArc.y;
  float high=uArc.z;
  float band=uArc.w;
  vec2 p=vUV*vec2(span+1.,1.)-.5;
  float x=p.x,y=p.y;
  float spill=abs(y);
  float along=min(x,span-x);
  float endDist=length(vec2(min(0.,along),y));
  float travel=x*8.4-t*24.;
  float braid=.12*sin(travel)*high;
  float pulse=stripe(0.,.21,fract(x*1.1-t*3.93+.5)-.5);
  float ripple=stripe(.005,.025+high*.017,spill-abs(braid)) * high;
  float hair=.015+high*(.022+.046*pulse);
  float core=stripe(hair*.62,hair+.014,endDist);
  float jet=stripe(.0,.14*high+.053,endDist);
  float aura=stripe(.016,.28+.116*high,endDist);
  float inside=smoothstep(-.03,.02,along);
  float wrap=high*inside;
  vec2 joint=vec2(along,y);
  float r=length(joint);
  float spark=strike(joint,t)*max(.3,high);
  float heat=stripe(.014,.465,r);
  float echo=fract(t*2.6);
  float ring=stripe(.0,.023,r-echo*.46)*(1.-echo)*high;
  float flashes=.0;
  if(uDetail>.64 && high>.1){
    float slice=fract(x*.91-t*3.7);
    float panel=sin(floor(x*.91-t*3.7)*4.81);
    float gap=.21+.077*sin(2.7*panel);
    float space=y-sign(panel)*gap;
    flashes=stripe(.04,.16,slice-.4)*stripe(.0,.023,space)*wrap;
  }
  vec3 violet=vec3(.474,.014,.94), magenta=vec3(1.,.044,.46);
  vec3 ink=mix(violet,vec3(.016,.19,.85),step(.5,band));
  vec3 pigment=mix(magenta,vec3(.02,.96,1.),step(.5,band));
  if(band>1.5){ink=vec3(1.,.117,.031);pigment=vec3(1.,.814,.02);}
  vec3 centre=vec3(1.,1.,.852);
  float helix=inside*ripple;
  float shine=max(core,max(spark,.8*flashes));
  float glow=max(max(jet,helix),max(ring,.98*heat*heat));
  float alpha=max(max(.81*aura,.89*heat),max(shine,glow));
  vec3 tint=mix(ink,pigment,glow);
  tint+=.31*helix;
  tint=mix(tint,centre,shine);
  finalColor=vec4(min(tint,vec3(1.))*alpha,alpha)*vColor;
}`;

interface Point {
  x: number;
  y: number;
}

/** One pair of moving sockets, one narrow sliver of shaded pixels. Reverse
 * the sockets to send the current home. The path has no history buffer. */
export class Plasma {
  readonly view = new Mesh({
    label: 'plasma',
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, RAY),
      resources: {
        plasma: {
          uArc: { value: new Float32Array([1, 0, 0, 0]), type: 'vec4<f32>' },
          uDetail: { value: 1, type: 'f32' },
        },
      },
    }),
  });

  draw(
    from: Point,
    to: Point,
    diameter: number,
    clock: number,
    power: number,
    band: number,
    detail: number,
  ) {
    const dx = to.x - from.x,
      dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const show = this.view;
    show.visible = diameter > 1 && power > 0.01 && length > 1;
    if (!show.visible || !show.shader) return;
    show.position.set(from.x + dx * 0.5, from.y + dy * 0.5);
    show.rotation = Math.atan2(dy, dx);
    show.scale.set(length + diameter, diameter);
    show.alpha = Math.min(1, power * 1.42);
    const u = show.shader.resources.plasma.uniforms;
    const arc = u.uArc;
    arc[0] = length / diameter;
    arc[1] = clock;
    arc[2] = power;
    arc[3] = band;
    u.uDetail = detail;
  }
}
