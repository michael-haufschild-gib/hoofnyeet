import { Mesh, type Texture } from 'pixi.js';
import {
  atlasBox,
  SCENE_MESH_VERTEX,
  unitMeshQuad,
} from '../shaders/scene-mesh';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import type { EyePose } from './projection';

// Express offsets in portrait heights, apart from the final atlas lookup.
// The photographed lids actually meet. Skin above and below stretches
// towards the seam and the eye packs down into the remaining slit.
const portrait = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPaper;
uniform vec4 uFrame;
uniform vec4 uLens; // focus (x,y), dilation, blink
uniform vec4 uAct;  // opening, empty socket, colour cue, water
const vec2 origin=vec2(.494,.554);
const vec2 scale=vec2(1.5,1.0);
vec4 samplePaper(vec2 xy){
  return texture(uPaper,uFrame.xy+clamp(xy,vec2(.002),vec2(.998))*uFrame.zw);
}

float seam(vec2 p){
  return p.y-.17*p.x*p.x-.002;
}
float rim(float x) {
  float c=x/.403;
  return max(.0,1.0-c*c);
}
float closeLid(float y,float h,float blink) {
  float d=abs(y);
  float hem=h*max(.038,1.0-blink);
  float outside=(.386-h)/max(.08,.386-hem);
  float folded=min(d,hem)*h/max(.00021,hem);
  float stretched=h+(d-hem)*outside;
  float vertical=mix(folded,stretched,step(hem,d));
  return mix(sign(y)*min(vertical,.386),y,smoothstep(.373,.39,d));
}

vec2 look(vec2 p) {
  vec2 q=p-uLens.xy;
  float r=length(q);
  // Dilate the centre only. Preserve the outer ring and corners.
  float size=uLens.z*(1.0-smoothstep(.044,.207,r));
  float weight=(1.0-smoothstep(.18,.342,r));
  return p-(uLens.xy+q*size)*weight;
}

// The new tenant of the orbit is the very same gentleman in miniature.
vec3 tenant(vec2 d,float stretch){
  float depth=length(d*vec2(.52,1.0));
  vec3 velvet=mix(vec3(.085,.019,.04),vec3(.49,.069,.096),smoothstep(.137,.217,depth));
  vec2 q=(d-.17*uLens.xy)/(.182+.258*stretch);
  vec4 tiny=samplePaper(origin+q/scale);
  float inside=1.0-smoothstep(.43,.48,length(q*vec2(.677,1.0)));
  return mix(velvet,tiny.rgb,inside*tiny.a);
}

// Burnish only the torn edge. The gloved hands pull it open from
// opposite corners of a narrow slit in the scenery.
vec4 reveal(vec4 ink,vec2 d){
  float u=abs(d.x);
  float fibres=sin(floor(d.x*86.0)*1.742)*.013+.021*sin(41.0*u);
  float gap=uAct.x*.779;
  float edge=gap-(abs(d.y+.061*d.x+fibres)+.26*u);
  float rolled=1.0-smoothstep(0.,.031,edge);
  vec3 tip=mix(vec3(.64,.21,.047),vec3(1.,.96,.728),rolled);
  ink.rgb=mix(ink.rgb,ink.a*tip,rolled);
  return ink*smoothstep(0.,.006,edge);
}

void main(){
  vec2 d=(vUV-origin)*scale;
  float arch=rim(d.x);
  float m=seam(d);
  float blink=uLens.w;
  float h=arch*mix(.208,.194,step(0.,m));
  vec2 fold=d;
  fold.y+=closeLid(m,h,blink)-m;
  vec2 source=look(fold);
  float inside=1.0-smoothstep(h-.008,h+.004,abs(seam(fold)));
  inside*=smoothstep(.01,.17,arch);
  vec4 ink=samplePaper(origin+mix(fold,source,inside)/scale);
  float radius=length(source);
  float iris=1.0-smoothstep(.168,.203,radius);
  float pupil=1.0-smoothstep(.081,.096,radius);
  float gold=uAct.z*iris*inside;
  float brightness=dot(ink.rgb,vec3(.19,.64,.17));
  ink.rgb=mix(ink.rgb,vec3(.86,1.51,.24)*brightness,gold*.805);
  float blush=inside*uAct.w*smoothstep(.15,.38,radius);
  ink.rgb=mix(ink.rgb,vec3(1.0,.415,.395)*ink.a,blush*.67);
  ink.rgb+=pupil*inside*vec3(.004,.054,.062);
  if(uAct.y>.0)ink.rgb=mix(ink.rgb,tenant(fold,uAct.y),uAct.y*inside);
  float lash=blink*arch*(1.0-smoothstep(.0,.012,abs(m)));
  ink.rgb=mix(ink.rgb,vec3(.161,.037,.036),lash);
  finalColor=reveal(ink,d)*vColor;
}`;

/** Paper cutaway. One sub-rectangle of the same atlas as the trampoline. */
export function portraitMesh(art: Texture) {
  return new Mesh({
    label: 'eyewitness',
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, portrait),
      resources: {
        uPaper: art.source,
        optics: {
          uFrame: { value: atlasBox(art), type: 'vec4<f32>' },
          uLens: { value: new Float32Array(4), type: 'vec4<f32>' },
          uAct: { value: new Float32Array(4), type: 'vec4<f32>' },
        },
      },
    }),
  });
}

/** Pose the iris and lens at a recorded instant. */
export function lookAt(
  mesh: ReturnType<typeof portraitMesh>,
  p: EyePose,
  green: boolean,
  quiet: boolean,
) {
  const u = mesh.shader?.resources.optics.uniforms;
  if (!u) return;
  const lens: Float32Array = u.uLens;
  const act: Float32Array = u.uAct;
  lens[0] = p.pupil.focusX;
  lens[1] = p.pupil.focusY;
  lens[2] = p.pupilSize;
  lens[3] = p.blink;
  act[0] = quiet ? 1 : p.open;
  act[1] = p.surprise;
  act[2] = Number(green);
  act[3] = p.tear;
  mesh.position.set(p.x, p.y);
  mesh.scale.set(p.width, p.height);
}
