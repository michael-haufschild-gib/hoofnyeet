import { Mesh, type Shader, type Texture } from 'pixi.js';
import type { ArcadeShot } from '../../crew/staging';
import {
  SCENE_MESH_VERTEX,
  atlasBox,
  unitMeshQuad,
} from '../shaders/scene-mesh';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import type { OperaPose } from './blocking';

// Re-register just the flexible regions of the engraving. The portrait has
// an open vowel. Two linear sections put the lip edge at a different height
// on each note, keeping the mole and the pearls out of the stretch.
const SOPRANO = `
in vec2 vUV;
in vec4 vColor;
uniform sampler2D uHead;
uniform vec4 uBox;
uniform vec2 uLook;
uniform float uOpen;
uniform float uFlush;
uniform float uLids;
uniform float uShock;
uniform float uTongue;
uniform float uQuake;
out vec4 finalColor;

float patchAt(vec2 d,float core,float outer){
  return 1.0-smoothstep(core,outer,length(d));
}

vec2 lips(vec2 d){
  float seam=.014+.083*uOpen;
  float edge=abs(d.y);
  float inLip=.081*min(1.0,edge/seam);
  float outLip=.091*max(0.0,(edge-seam)/(.172-seam));
  vec2 mapped=vec2(d.x*(1.2-.36*uOpen),sign(d.y)*(inLip+outLip));
  float axis=(1.0-smoothstep(.047,.139,abs(d.x)));
  return mix(d,mapped,axis*(1.0-smoothstep(.132,.173,edge)));
}

vec3 eyes(vec3 ink, vec2 d, vec2 q){
  float whiten=patchAt(q-vec2(.0,-.017),.011,.016);
  ink=mix(ink,vec3(.997,.967,.935),whiten);
  vec2 offset=d-uLook;
  offset.x+=sign(vUV.x-.508)*.025*uShock;
  float iris=patchAt(offset,.012,.017);
  vec3 ball=mix(vec3(.055,.019,.055),vec3(.36,.136,.089),smoothstep(.002,.016,length(offset)));
  vec3 pupil=mix(ball,vec3(1.),patchAt(offset+vec2(.003,.005),.002,.005));
  return mix(ink,pupil,iris*(1.0-uLids));
}

void main(){
  vec2 p=vUV;
  vec2 mouth=p-vec2(.508,.64);
  vec2 local=lips(mouth);
  vec2 q=p+(local-mouth);
  vec2 cheek=vec2(abs(p.x-.508)-.192,(p.y-.584)*.91);
  float puff=patchAt(cheek,.021,.157)*uFlush;
  q-=vec2(sign(p.x-.508)*cheek.x,cheek.y)*puff*.35;
  vec2 eye=vec2(abs(p.x-.508)-.095,p.y-.389);
  float lid=patchAt(eye,.036,.105);
  q.y+=eye.y*lid*uLids*1.72;
  float nose=patchAt((p-vec2(.508,.45))*vec2(.96,1.18),.015,.103);
  q.x+=nose*uQuake;
  q.y-=nose*uFlush*.008;
  vec4 ink=texture(uHead,uBox.xy+clamp(q,vec2(.002),vec2(.998))*uBox.zw);
  ink.rgb=eyes(ink.rgb,vec2(p.x-.508-sign(p.x-.508)*.095,eye.y),vec2(eye.x,q.y-.389));
  vec2 inside=local*vec2(1.56,1.);
  float palate=patchAt(inside,.064,.079);
  float tip=patchAt(inside-vec2(uQuake,.089-.04*uTongue),.052,.059);
  vec3 tongue=mix(vec3(.67,.028,.122),vec3(1.,.46,.49),smoothstep(.016,.055,inside.y));
  ink.rgb=mix(ink.rgb,tongue,tip*palate*uTongue);
  ink.rgb+=vec3(.161,-.136,-.089)*puff;
  ink.rgb+=vec3(.17,.09,.03)*ink.a*lid*uFlush;
  finalColor=ink*vColor;
}
`;

/** One small shaded quad. Eyes track the actual wreck and cross on a
 * successful extraction. Tongue, nostrils and cheeks follow the voice. */
export class Soprano {
  readonly view: Mesh<ReturnType<typeof unitMeshQuad>, Shader>;
  private look = new Float32Array(2);
  constructor(face: Texture) {
    this.view = new Mesh({
      geometry: unitMeshQuad(-0.5, -0.5),
      label: 'prima-donna',
      shader: new SceneShader({
        gl: proceduralProgram(SCENE_MESH_VERTEX, SOPRANO),
        resources: {
          uHead: face.source,
          singer: {
            uBox: { value: atlasBox(face), type: 'vec4<f32>' },
            uLook: { value: this.look, type: 'vec2<f32>' },
            uOpen: { value: 0, type: 'f32' },
            uFlush: { value: 0, type: 'f32' },
            uLids: { value: 0, type: 'f32' },
            uShock: { value: 0, type: 'f32' },
            uTongue: { value: 0, type: 'f32' },
            uQuake: { value: 0, type: 'f32' },
          },
        },
      }),
    });
  }

  draw(shot: ArcadeShot, p: OperaPose) {
    const shader = this.view.shader;
    if (!shader) return;
    const { angle, x, y, size, time, voice, gasp, wince, gargle, motion } = p;
    const aim = Math.atan2(shot.y - y, shot.x - x) - angle;
    this.look[0] = 0.024 * Math.cos(aim) * (1 - gargle);
    this.look[1] = 0.013 * Math.sin(aim) - voice * 0.014 - gargle * 0.016;
    const u = shader.resources.singer.uniforms;
    u.uOpen = Math.min(1, 0.04 + voice + 0.72 * gasp + 0.53 * gargle);
    u.uFlush = Math.min(1, voice * 0.75 + wince + 0.52 * gargle);
    u.uLids = wince * 0.94;
    u.uShock = gargle;
    u.uTongue = Math.max(voice * 0.76, gargle, gasp);
    u.uQuake = motion * 0.017 * Math.sin(time * 39) * (gargle + voice * 0.4);
    this.view.position.set(x, y);
    this.view.scale.set(size);
    this.view.rotation = angle;
  }

  dispose() {
    this.view.shader?.destroy();
    this.view.geometry.destroy();
    this.view.destroy();
  }
}
