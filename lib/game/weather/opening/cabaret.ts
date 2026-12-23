import type { OpeningEffect } from './actors';

const heartburn: OpeningEffect = {
  sheets: ['streetlight'],
  ink: `
  float beat=pow(.5+.5*sin(5.*t),4.);
  vec2 h=p/(.91+.05*beat+.081*pull);
  float scar=.089*sin(11.*h.y)+.027*sin(33.*h.y);
  float torn=.126*done+.101*hit;
  h.x-=sign(h.x-scar)*torn;
  vec2 b=mirror(h);
  float cap=length(b-vec2(.311,-.271))-.38;
  float v=max((b.x+.85*h.y-.628)*.72,-h.y-.085);
  float heart=max(min(cap,v),torn-abs(p.x-scar));
  float ring=abs(heart-.104-.054*sin(4.*t));
  coat(c,bubble,(1.-smoothstep(.009,.251,heart))*.41);
  fill(c,ring-.014,lemon);
  cel(c,heart,mix(vec3(.78,.005,.173),bubble,smoothstep(.09,.62,-h.y)));
  fill(c,max(heart+.018,abs(heart+.049)-.015),coral);
  float sine=fract((h.x+.31*t)*.81);
  float peak=max(0.,1.-abs(sine-.5)*14.);
  float trace=abs(h.y-.17-.308*peak*sin(sine*42.+1.));
  fill(c,max(heart+.06,trace-.015),milk);
  glint(c,b-vec2(.37,-.476),.097+.034*beat);
  `,
  draw(p, q) {
    const bob = 0.044 * Math.cos(q.t * 4);
    const knocked = 0.24 * q.hit + 0.087 * q.open;
    p.pin('flirt', -0.46 - knocked, 0.211 + bob, 0.838, -0.23 - 0.28 * q.hit);
    p.pin('smitten', 0.46 + knocked, 0.185 - bob, 0.79, 0.23 + 0.28 * q.hit);
    p.pin(
      p.clean ? 'keyHeart' : 'heart',
      0,
      -0.141 - 0.278 * q.hit,
      0.58 + 0.1 * q.press,
      0.12 * Math.sin(q.t * 4),
      1 - q.open,
    );
    p.pin('smooch', 0, -0.1, 0.667 + 0.23 * q.hit, -0.1, q.open);
    p.spit(q, ['heart', 'droplet', 'tooth'], 0, -0.128);
    p.throwToPony('smooch', q, 0.055, -0.058, 0.463, 0.238);
  },
};

// One pendulum drives both pincers and the passenger dangling from them.
const grabber: OpeningEffect = {
  sheets: ['blood-drive', 'discotheque'],
  ink: `
  float swing=.453*sin(t*2.11)*(1.-pull*.81)*(1.-done);
  vec2 b=p-vec2(swing,-.324+.303*pull-.154*done-.11*hit);
  float rail=box(p+vec2(.0,.762),vec2(.893,.066),.047);
  cel(c,rail,mix(dark,gold,step(.5,fract((p.x+p.y)*5.))));
  cel(c,box(vec2(b.x,p.y+.763),vec2(.167,.102),.068),coral);
  float chain=box(b+vec2(.0,.336),vec2(.052,.324),.013);
  chain=max(chain,-.735-p.y);
  cel(c,chain,mix(ice,milk,step(.5,fract(b.y*12.+pull*4.))));
  vec2 hook=mirror(b);
  float spread=.398+.084*pull-.14*done;
  vec2 elbow=vec2(spread,.264);
  float jaw=min(line(hook,vec2(.11,.023),elbow),
    line(hook,elbow,vec2(spread-.143,.533)));
  cel(c,jaw-.064,mix(lake,ice,.72));
  fill(c,jaw-.016,milk);
  cel(c,length(hook-elbow)-.084,dark);
  fill(c,length(hook-elbow)-.042,lemon);
  cel(c,box(b,vec2(.223,.087),.052),red);
  cel(c,length(b)-.102,gold);
  fill(c,length(b)-.061,lime);
  cel(c,box(p-vec2(0.,.7),vec2(.815,.096),.033),orchid);
  float chase=abs(fract((p.x+.217*t)*6.)-.5)-.23;
  fill(c,max(chase,max(a.x-.751,abs(p.y-.69)-.034)),lemon);
  `,
  draw(p, q) {
    const x =
      0.453 * Math.sin(q.t * 2.11) * (1 - 0.81 * q.press) * (1 - q.open);
    const y = 0.33 + 0.152 * q.press - 0.434 * q.open - 0.105 * q.hit;
    p.pin(
      !p.clean && q.open > 0.45 ? 'palePig' : 'piglet',
      x * q.open,
      y,
      0.649 + 0.046 * q.press,
      x * 0.16 + 0.13 * q.hit,
      1,
      1 - 0.176 * q.press + 0.13 * q.hit,
    );
    p.pin('glitterBall', -0.55, 0.438, 0.336, -0.37);
    p.pin('panicEgg', 0.55, 0.427, 0.397, 0.27 + 0.09 * Math.sin(q.t * 6));
    p.spit(q, ['jam', 'tooth', 'heart'], x * 0.6, -0.07);
  },
};

const nappy: OpeningEffect = {
  sheets: ['house-calls', 'menagerie'],
  ink: `
  float drift=.111*sin(t*3.);
  vec2 b=p-vec2(.074, .24+.163*pull-.28*hit);
  float stink=.21*sin(b.y*7.+t*2.2)+drift;
  vec2 funk=vec2(b.x-stink,b.y+.194);
  float whiff=abs(funk.x)-.29-.069*sin(t*3.+b.y*13.);
  float plume=.51+.33*cos(b.y*13.+t*4.4);
  float tail=1.-smoothstep(.21,.68,abs(funk.y+.076));
  coat(c,lime,(1.-smoothstep(-.18,.171,whiff))*tail*plume);
  float curl=abs(abs(funk.x)-.27);
  coat(c,lemon,soft(curl-.014)*tail*.79);
  vec2 d=mirror(b);
  float fold=min(oval(d-vec2(.177,.055),vec2(.394,.314)),
    oval(d-vec2(.0,.058),vec2(.25,.377)));
  float tie=length(d-vec2(.0,-.274))-.102;
  cel(c,min(fold,tie),mix(ice,milk,smoothstep(.407,.78,1.-abs(b.x)-.42*b.y)));
  fill(c,max(fold+.03,abs(b.y-.138*sin(4.8*d.x)-.181)-.028),orchid);
  cel(c,oval(d-vec2(.341,-.06),vec2(.124,.052)),lemon);
  glint(c,vec2(d.x-.417,d.y+.123),.045);
  `,
  draw(p, q) {
    const sway = 0.068 * Math.cos(3.5 * q.t);
    p.pin(
      'stork',
      -0.186 + sway,
      -0.355 - sway - 0.112 * q.hit,
      1.04,
      -0.153 - 0.126 * q.hit,
    );
    p.pin(
      p.clean ? 'panicEgg' : 'snotRocket',
      0.082,
      0.306 + 0.16 * q.press - 0.28 * q.hit,
      0.488 + 0.1 * q.hit,
      0.15 + sway,
      0.86 + 0.14 * q.hit,
    );
    p.pin(
      'bumble',
      0.566 + 0.129 * Math.cos(q.t * 4),
      -0.218 + 0.172 * Math.sin(q.t * 5),
      0.281,
      -0.216 + sway,
    );
    p.spit(
      q,
      p.clean ? ['soap', 'wedge'] : ['pickle', 'droplet', 'sausage'],
      0,
      0.301,
      0.85,
    );
    p.throwToPony(p.clean ? 'panicEgg' : 'pickle', q, 0.082, 0.234, 0.537);
  },
};

const brass: OpeningEffect = {
  sheets: ['vaudeville', 'riot'],
  ink: `
  vec2 s=spin(p+vec2(.218,.03),-.39);
  float rr=length(s);
  float source=max(s.x-.026,.01);
  float cone=abs(s.y)-source*.641-.06;
  float bars=fract(rr*3.97-t*1.78-.86*done);
  float a1=1.-smoothstep(-.046,.017,max(cone,-s.x));
  float wave=1.-smoothstep(.04,.128,abs(bars-.39));
  float darken=1.-smoothstep(.735,1.186,rr);
  coat(c,red,.33*darken*a1);
  coat(c,dark,soft(abs(bars-.39)-.165)*a1*darken);
  coat(c,mix(gold,lemon,hit),wave*a1*darken);
  float hiss=sin(54.*s.x-8.*t)*.116*(.37+source);
  float crack=max(-s.x,abs(s.y-hiss)-.021);
  coat(c,milk,soft(crack)*darken);
  float plump=.16+.22*pull+.12*hit;
  float bell=max(abs(s.y)-plump*(s.x+.61),abs(s.x+.032)-.302);
  cel(c,bell,gold);
  fill(c,max(bell+.022,abs(s.y+.048)-.023),milk);
  cel(c,oval(s-vec2(.274,0.),vec2(.07,.26+plump*.26)),lemon);
  fill(c,oval(s-vec2(.287,0.),vec2(.032,.19+plump*.25)),plum);
  `,
  draw(p, q) {
    const boom = 0.122 * q.hit + 0.041 * q.press;
    p.pin(
      'tuba',
      -0.456 - boom,
      0.224,
      0.849 + 0.122 * q.press,
      -0.416 - 0.076 * Math.cos(q.t * 6),
      1,
      1 - 0.111 * q.press,
    );
    p.pin(
      q.open > 0.36 ? 'fireGoose' : 'goose',
      0.327 + boom,
      -0.24 - 0.167 * q.hit,
      0.794 + 0.122 * q.hit,
      0.104 * Math.cos(q.t * 5) + 0.084 + q.hit * 1.18,
      1,
      1 - 0.25 * q.hit,
    );
    for (let i = 0; i < 3; i++) {
      const a = (q.t * 0.84 + i / 3) % 1;
      p.pin(
        'quaver',
        0.079 + a * 0.796,
        0.033 + 0.352 * a - 0.431 * Math.sin(4.6 * a),
        0.17 + a * 0.08,
        0.16 + 0.54 * a,
        4 * a * (1 - a),
      );
    }
    p.spit(q, ['wing-left', 'wing-right', 'quill'], 0.43, -0.209, 0.69);
  },
};

const overtime: OpeningEffect = {
  sheets: ['haberdashery'],
  ink: `
  vec2 b=p+vec2(.071,.052);
  b.y-=done*.209*smoothstep(.018,.56,b.y)*(.56+.44*sin(18.*b.x));
  float r=length(b);
  float angle=atan(b.x+.0001,b.y);
  float band=.627+.012*sin(angle*12.+t*2.);
  cel(c,r-band-.087,mix(gold,lemon,smoothstep(-.186,.683,-b.y)));
  cel(c,r-band+.018,milk);
  float ticks=abs(sin(angle*6.));
  fill(c,max(abs(r-.495)-.071,ticks-.117),plum);
  fill(c,max(abs(r-.381)-.007,ticks-.134),red);
  vec2 m=spin(b,t*1.57+pull*1.72+9.*done);
  vec2 h=spin(b,t*.172+1.48+4.*done);
  float sweep=min(line(m,vec2(0.,.081),vec2(0.,-.447))-.042,
    line(h,vec2(0.,.068),vec2(0.,-.318))-.054);
  fill(c,sweep,dark);
  fill(c,sweep+.021,red);
  cel(c,r-.085,gold);
  glint(c,b-vec2(-.489,-.506),.104);
  `,
  draw(p, q) {
    const gone = Math.min(1, q.open * 1.45);
    p.pin(
      'littleShit',
      0.182,
      0.302 + 0.077 * Math.cos(3 * q.t),
      0.97,
      -0.064 + 0.13 * q.press,
      1 - gone,
      1 - 0.22 * q.press,
    );
    p.pin(
      p.clean ? 'ghost' : 'cleanBones',
      0.182,
      0.29 - 0.297 * q.hit,
      0.92,
      0.11 + 0.64 * q.hit,
      gone,
    );
    p.pin(
      'reaper',
      -0.598,
      0.344 - 0.154 * q.hit,
      0.614,
      -0.18 - 0.141 * Math.sin(3 * q.t),
      0.78 + 0.22 * q.open,
    );
    p.spit(q, ['bone', 'tooth', 'droplet'], 0.23, 0.083);
  },
};

/** Five independent sky acts with a short answer to the trampoline. */
export const cabaret = { heartburn, grabber, nappy, brass, overtime };
