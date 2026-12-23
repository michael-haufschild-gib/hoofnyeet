import type { OpeningEffect } from './actors';

const peeper: OpeningEffect = {
  sheets: ['giblets'],
  ink: `
  float blink=pow(.5+.5*cos(t*2.27-1.51),32.);
  float wide=.46+.132*pull+.109*hit-.391*blink-.068*done;
  vec2 b=vec2(p.x,p.y+.061);
  float edge=abs(b.y)-(1.-1.51*b.x*b.x)*wide;
  cel(c,edge-.089,mix(orchid,plum,done));
  cel(c,edge,mix(milk,plum,done));
  vec2 v=vec2(a.x,b.y);
  float vein=.021*sin(v.x*27.+6.*t)+.071*sin(v.x*8.);
  float root=abs(abs(v.y)-.166-vein);
  float fork=abs(abs(v.y)+v.x*.63-.515-vein);
  float scar=min(root,min(fork+.004,abs(v.y+.039+vein)));
  coat(c,goo,soft(max(edge+.015,max(scar-.011,.347-v.x)))*(.76-.56*clean));
  vec2 pupil=b-vec2(.237*sin(t*2.03),.098+.071*cos(t*3.25));
  float focus=length(pupil);
  float iris=.317+.046*pull;
  float ray=.51+.29*cos(19.*atan(pupil.y,pupil.x+.0002)+t);
  float skin=max(edge,focus-iris);
  float pupilSize=.121+.072*pull+.097*hit;
  vec4 eye=vec4(0.);
  cel(eye,skin,mix(lake,ice,ray));
  fill(eye,max(edge,abs(focus-iris+.05)-.014),foam);
  fill(eye,max(edge,focus-pupilSize),dark);
  fill(eye,max(edge,length(pupil+.086)-.065),milk);
  fill(eye,max(edge,length(pupil-vec2(.031,-.124))-.033),milk);
  c=c*(1.-eye.a*(1.-done))+eye*(1.-done);
  float leak=length(vec2(a.x-.329,b.y-.328-.173*done));
  coat(c,goo,soft(leak-.061)*done);
  `,
  draw(p, q) {
    const key = p.clean ? 'beachBall' : 'strayEye';
    const y = 0.434 + 0.077 * Math.cos(q.t * 3.4);
    p.pin(
      key,
      -0.022,
      y - 0.248 * q.hit,
      0.603 + 0.195 * q.hit,
      0.183 * Math.sin(q.t * 4.6),
      q.open,
    );
    p.pin(
      'wing-left',
      -0.386,
      y - 0.102 * q.hit,
      0.365,
      -0.52 * Math.sin(q.t * 7),
      q.open,
    );
    p.pin(
      'wing-right',
      0.345,
      y - 0.102 * q.hit,
      0.365,
      0.52 * Math.sin(q.t * 7),
      q.open,
    );
    p.spit(q, ['droplet', 'jam', 'eye'], 0, 0);
    p.throwToPony('eye', q, 0.16, 0.033, 0.446);
  },
};

const jackpot: OpeningEffect = {
  sheets: ['specimens', 'discotheque'],
  ink: `
  vec2 b=p+vec2(.071,-.016);
  float slot=box(b,vec2(.742,.526),.127);
  float lever=.497*pull-.113;
  float rod=line(b,vec2(.699,.205),vec2(.871,lever));
  cel(c,rod-.043,ice);
  cel(c,length(b-vec2(.871,lever))-.103,red);
  cel(c,slot,mix(coral,red,.55+.38*b.y));
  cel(c,slot+.086,gold);
  float bulbs=abs(fract(b.x*6.91+.5)-.5);
  float row=length(vec2(bulbs*.145,abs(b.y)-.47))-.033;
  fill(c,max(row,abs(b.x)-.61),mix(milk,lemon,.5+.41*sin(11.*b.x-4.*t)));
  float n=floor(b.x/.414+.5);
  vec2 tile=vec2(b.x-n*.414,b.y);
  float reel=max(box(tile,vec2(.189,.306),.032),abs(b.x)-.631);
  vec3 paper=mix(milk,lemon,done*(1.-fail));
  cel(c,reel,paper*(1.-.39*smoothstep(.082,.321,abs(b.y))));
  float pair=abs(fract(4.*b.y-t*(.61+.18*n))-.5);
  coat(c,plum,soft(max(reel+.012,pair-.045))*(.21+.52*pull)*(1.-done));
  float slit=box(b-vec2(.0,.362),vec2(.313,.037),.037);
  fill(c,slit,dark);
  `,
  draw(p, q) {
    const row = ['brain', 'heart', 'tooth'];
    const win = q.missed ? 'panicEgg' : 'diamond';
    for (const [i, key] of row.entries()) {
      const x = -0.071 + (i - 1) * 0.414;
      const bob = 0.109 * Math.sin((6 + i) * q.t + q.press * 4) * (1 - q.open);
      p.pin(key, x, 0.016 + bob, 0.312, 0.113 * Math.sin(q.t * 7), 1 - q.open);
      p.pin(win, x, 0.016 - bob, 0.326 + 0.072 * q.hit, 0.204 * q.hit, q.open);
    }
    p.pin(
      'crown',
      -0.069,
      -0.638 - 0.063 * q.hit,
      0.509,
      -0.132 + 0.129 * Math.cos(q.t * 2.34),
    );
    p.spit(q, ['bling', 'diamond', 'crown'], -0.063, 0.37, 0.95);
    p.throwToPony('bling', q, 0.046, 0.354, 0.39);
  },
};

const specimen: OpeningEffect = {
  sheets: ['specimens', 'laboratory'],
  ink: `
  vec2 b=vec2(p.x,p.y+.052);
  float vat=box(b,vec2(.462,.657),.242);
  float arm=abs(b.y)-.654;
  cel(c,vat-.024,ice);
  float inside=soft(vat+.029);
  c*=1.-inside*.871;
  vec2 u=b*vec2(1.,.74);
  vec2 h=u-vec2(.231*sin(t*2.51),.41*cos(t*3.27));
  vec2 k=u-vec2(.239*cos(t*2.3),.4*sin(t*1.72));
  vec2 m=u-vec2(-.232*sin(t*1.76),-.3*cos(t*2.32));
  float gel=.042/(dot(h,h)+.003)+.031/(dot(k,k)+.003)+.032/(dot(m,m)+.003);
  float pulse=gel+.65*pull+.56*hit;
  vec3 fluid=mix(lime,goo,done);
  coat(c,foam,.182*inside);
  coat(c,fluid,inside*smoothstep(.89,1.,pulse)*.58);
  coat(c,milk,inside*(1.-smoothstep(.05,.163,abs(pulse-1.)))*.92);
  float shine=box(b+vec2(.359,.087),vec2(.026,.221),.026);
  fill(c,shine,milk);
  cel(c,box(vec2(b.x,arm),vec2(.511,.106),.064),mix(lake,orchid,.57));
  fill(c,max(abs(arm)-.068,abs(b.x)-.428),ice);
  float dial=length(vec2(b.x,arm));
  cel(c,dial-.093,fluid);
  `,
  draw(p, q) {
    const y = -0.073 + 0.057 * Math.sin(q.t * 2.75);
    const rot = 0.175 * Math.cos(q.t * 2.4) + 0.19 * q.press;
    p.behind('guinea', 0, y, 0.727, rot, 1 - q.open);
    p.behind(
      p.clean ? 'magicRabbit' : 'mutation',
      0,
      y - 0.081 * q.hit,
      0.826,
      -rot,
      q.open,
    );
    p.pin(
      'rubberGlove',
      0.528,
      0.29 - 0.382 * q.press,
      0.524,
      0.11 - 0.49 * q.hit,
    );
    p.spit(
      q,
      p.clean ? ['donut', 'soap'] : ['intestines', 'brain', 'droplet'],
      0.0,
      -0.38,
    );
    p.throwToPony(p.clean ? 'wedge' : 'kidney', q, 0.024, -0.319, 0.426);
  },
};

const disco: OpeningEffect = {
  sheets: ['vaudeville', 'discotheque'],
  ink: `
  float lift=sin(t*3.92)+.46*pull;
  float light=abs(a.x-.706+(.65+.45*lift)*(p.y+.566));
  float span=.071+.11*(p.y+.59);
  float cone=soft(max(light-span,abs(p.y+.061)-.648));
  coat(c,mix(ice,bubble,step(.0,p.x)),cone*(.47+.347*hit));
  float x=floor((p.x+.053)/.106);
  float gain=.232*sin(t*5.+x*1.32)+.22*sin(2.73*t+x);
  float head=-.061+gain-.19*pull-.22*hit;
  float bar=max(abs(p.x-x*.106)-.041,max(p.y-.48,head-p.y));
  float cell=abs(fract(p.y*14.)-.5)-.381;
  float rack=max(max(bar,cell),abs(p.x)-.802);
  vec3 band=mix(ice,lime,smoothstep(-.214,.326,p.y));
  band=mix(band,bubble,smoothstep(.03,.38,-p.y));
  cel(c,rack,band);
  vec2 b=vec2(p.x/(1.+(p.y-.47)*.81),p.y-.612);
  float floorMat=box(b,vec2(.692,.132),.058);
  vec2 tile=floor(b*vec2(6.,17.)+vec2(t*2.,0.));
  vec3 glow=mix(orchid,bubble,mod(tile.x+tile.y,2.));
  cel(c,floorMat,glow);
  glint(c,vec2(a.x-.539,p.y+.487),.071+.055*(.5+.5*lift));
  `,
  draw(p, q) {
    const beat = Math.sin(q.t * 6.4);
    const spin = 1.412 * q.open;
    p.pin(
      'glitterBall',
      0.087 * Math.sin(q.t * 1.73),
      -0.561 - 0.04 * beat,
      0.534,
      q.t * 0.63,
    );
    p.pin(
      'ballerina',
      -0.12 + 0.215 * beat,
      0.133 - 0.254 * q.hit,
      0.982,
      0.174 * beat + spin,
      1,
      1 - 0.072 * beat,
    );
    p.pin(
      'boomBox',
      -0.47,
      0.439 + 0.031 * beat,
      0.504 + 0.092 * q.hit,
      -0.061 * beat,
    );
    p.pin(
      'sneaker',
      0.476,
      0.395 - 0.574 * q.open,
      0.453 + 0.072 * q.hit,
      0.15 + spin,
    );
    p.spit(q, ['quaver', 'vinyl', 'tooth'], 0.0, 0.142);
    p.throwToPony('sneaker', q, 0.461, 0.079, 0.501);
  },
};

const haunting: OpeningEffect = {
  sheets: ['ceremony'],
  ink: `
  vec2 b=p+vec2(0.,.1);
  float breath=.052*sin(t*3.7)+.062*pull+.087*hit;
  float arch=max(length(vec2(b.x,min(.0,b.y+.073)))-.528-breath,b.y-.614);
  float brick=abs(fract((b.y-.03)*6.)-.5)-.436;
  vec3 stone=mix(orchid,lake,.39+.25*b.y);
  cel(c,arch-.109,mix(plum,stone,step(brick,0.)));
  cel(c,arch,mix(dark,plum,.44+.223*sin(9.*b.y-t*3.)));
  float mist=.036*cos(11.*b.x+2.*t)+.031*sin(16.*b.x-t*3.);
  float veil=abs(b.y-.419+mist)-.088;
  coat(c,foam,soft(max(veil,arch+.023))*.45);
  float little=sin(a.x*28.+t*1.78)*.036;
  vec2 w=vec2(a.x-.634+.031*sin(7.*p.y+2.*t),p.y-.24+little);
  float fire=oval(w,vec2(.164-.093*smoothstep(.0,.23,-w.y),.252));
  cel(c,fire,foam);
  fill(c,fire+.042,ice);
  vec2 f=vec2(abs(w.x)-.051,w.y-.033);
  fill(c,oval(f,vec2(.021,.047)),dark);
  cel(c,box(p-vec2(.0,.588),vec2(.745,.085),.067),plum);
  `,
  draw(p, q) {
    const turn = 0.183 * Math.sin(q.t * 2.38);
    const y = 0.071 * Math.cos(q.t * 2.81);
    p.pin(
      'casket',
      0,
      0.083 - 0.224 * q.open,
      0.9 - 0.38 * q.open,
      turn + 1.46 * q.open,
      1 - 0.64 * q.open,
    );
    p.pin(
      'ghost',
      0.102 * Math.cos(2.24 * q.t),
      -0.17 + y - 0.286 * q.open,
      0.319 + 0.568 * q.open,
      turn + 0.35 * q.hit,
    );
    p.pin('bouquet', -0.446, 0.514 + 0.024 * Math.sin(q.t * 4), 0.452, -0.213);
    p.spit(q, ['ghost-head', 'bone', 'wings'], 0.018, -0.175);
    p.throwToPony('ghost-head', q, 0.067, -0.301, 0.438);
  },
};

/** Otherworldly medical, musical and gambling accidents. */
export const arcade = { peeper, jackpot, specimen, disco, haunting };
