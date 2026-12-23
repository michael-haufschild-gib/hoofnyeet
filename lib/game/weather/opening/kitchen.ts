import type { OpeningEffect } from './actors';

// The plug goes down. Everything that used to be below it comes back up.
const whirlpool: OpeningEffect = {
  sheets: ['pantomime', 'diner'],
  ink: `
  vec2 lid=(p+vec2(0.,.235))*vec2(1.,1.02+.13*pull);
  float seat=length(lid)-.58;
  cel(c,seat,mix(ice,milk,1.-smoothstep(-.4,.37,lid.y)));
  fill(c,seat+.062,lake);
  fill(c,seat+.088,mix(ice,milk,.71));
  float bowl=max(oval(p-vec2(0.,.235),vec2(.66,.54)),.14-p.y);
  cel(c,bowl,mix(vec3(.39,.57,.84),milk,smoothstep(-.37,.64,p.x)));
  fill(c,box(p-vec2(-.04,.675),vec2(.35,.082),.066),ice);
  cel(c,box(p-vec2(0.,.736),vec2(.402,.066),.05),milk);
  vec2 q=(p-vec2(0.,.108))*vec2(1.,2.36-.27*hit);
  float r=length(q);
  cel(c,r-.78,milk);
  fill(c,r-.682,dark);
  float spiral=atan(q.y,q.x+.001)+r*13.-(2.6*t+5.*done);
  float tide=.5+.5*cos(spiral*2.);
  vec3 sea=mix(lake,mix(ice,goo,done*.74),tide);
  fill(c,r-.644,mix(dark,sea,smoothstep(.015,.39,r)));
  fill(c,max(max(r-.628,.256-r),.95-tide),milk);
  glint(c,q*vec2(1.,.54)-vec2(.6,-.16),.077+.024*sin(t*5.));
  `,
  draw(p, q) {
    const bob = 0.064 * Math.sin(q.t * 5);
    const reach = 0.13 * q.press - 0.33 * q.hit;
    const w = 0.33 - q.open * 0.21;
    p.pin(
      p.clean ? 'panicEgg' : 'pickle',
      -0.245 + 0.116 * q.hit,
      -0.016 + bob - 0.54 * q.hit,
      w + 0.16 * q.hit,
      0.24 + 0.23 * Math.sin(q.t * 4) - q.open * 2,
    );
    p.pin(
      p.clean ? 'duckHorn' : 'gutPlunger',
      0.163,
      -0.217 + reach + bob * 0.38,
      0.715 + 0.083 * q.press,
      -0.18 + 0.067 * Math.sin(q.t * 6),
    );
    p.spit(q, ['droplet', 'soap', 'jam'], 0, 0.02);
    p.throwToPony(p.clean ? 'beachBall' : 'snotRocket', q, -0.1, 0.015, 0.45);
  },
};

// The sausage stays in front of the cutting edge until the actual jump.
const slicer: OpeningEffect = {
  sheets: ['menagerie'],
  ink: `
  vec2 b=p+vec2(.068,.015);
  float r=length(b);
  float theta=atan(b.y,b.x+.001);
  float advance=t*1.92+pull*.29+done*.59;
  float cog=fract((theta-advance)*(14./(PI*2.)));
  float tooth=.651+.147*smoothstep(.11,.91,cog)*(1.-smoothstep(.92,.99,cog));
  vec3 steel=mix(vec3(.236,.411,.655),milk,.51+.43*sin(5.*theta-.73*advance));
  cel(c,r-tooth,steel);
  fill(c,abs(r-.58)-.017,lake);
  fill(c,abs(r-.536)-.009,milk);
  float slot=abs(sin((theta-advance)*3.));
  float edge=length(vec2(r-.412,slot*.13))-.042;
  cel(c,edge,plum);
  cel(c,r-.237,red);
  cel(c,r-.126,gold);
  fill(c,box(spin(b,advance),vec2(.083,.016),.014),dark);
  float spray=sin(theta*7.+advance*5.);
  float streak=.36+done*.26+.12*spray;
  coat(c,goo,soft(max(r-tooth,streak-r))*done*.84);
  glint(c,b-vec2(.41,-.508),.1+.036*sin(t*6.));
  `,
  draw(p, q) {
    const x = 0.329 - 0.298 * q.press;
    const pop = q.quiet ? 0 : q.open;
    p.pin(
      p.clean ? 'wedge' : 'wiener',
      x - 0.75 * pop,
      0.148 + 0.044 * Math.sin(6 * q.t) - 0.31 * q.hit,
      0.99 - 0.23 * q.press,
      -0.92 - 0.1 * q.press + pop * 3,
      1 - q.open,
    );
    p.pin(
      p.clean ? 'cheese' : 'sausage',
      -0.39 - 0.12 * q.hit,
      0.14 - 0.47 * q.hit,
      0.81,
      0.74 + pop * 3,
      q.open,
    );
    p.pin(
      p.clean ? 'wedge' : 'sausage',
      0.369 + 0.15 * q.hit,
      0.25 - 0.3 * q.hit,
      0.69,
      -1.18 - pop * 4,
      q.open,
    );
    p.spit(q, ['sausage', 'droplet', 'jam', 'tooth'], 0, -0.14);
    p.throwToPony('sausage', q, 0.24, 0.14, 0.42);
  },
};

const extractor: OpeningEffect = {
  ink: `
  vec2 b=vec2(a.x,p.y+.213-.107*pull+.128*hit);
  float horseshoe=length(vec2(b.x,min(b.y,0.)))-.413;
  float core=max(abs(horseshoe)-.147,b.y-.37);
  cel(c,core,mix(red,coral,.42+.41*sin(14.*horseshoe)));
  fill(c,max(abs(horseshoe+.065)-.022,b.y-.304),milk);
  cel(c,box(b-vec2(.413,.4),vec2(.172,.109),.035),
    mix(lake,milk,smoothstep(.274,.48,b.x)));
  vec2 e=vec2(b.x-.413,b.y-.51);
  float d=length(e*vec2(.96,1.19));
  float pitch=fract(d*5.-t*1.49-done*2.);
  float pulse=1.-smoothstep(.0,.88,d);
  float glow=soft(max(abs(pitch-.4)*.24-.018,-e.y));
  coat(c,mix(ice,lemon,hit),pulse*glow*.82);
  float arc=.472-.4*b.x*b.x+.08*sin(b.x*22.+6.*t)+.035*sin(b.x*69.+9.*t);
  float bolt=max(abs(b.y-arc)-.017,b.x-.34);
  fill(c,bolt-.01,lake);
  fill(c,bolt,lemon);
  glint(c,e-vec2(.015,.02),.136+.045*cos(t*5.));
  `,
  draw(p, q) {
    const t = q.t;
    const dy = 0.054 * Math.cos(5 * t) + 0.106 * q.press;
    p.pin(
      p.clean ? 'panicEgg' : 'madMolar',
      0.025,
      0.53 + dy - q.hit * 0.45,
      0.69 - 0.06 * q.press,
      -0.12 + 0.09 * Math.cos(6.2 * t),
      1 - q.open,
      1 + 0.1 * q.press,
    );
    p.pin(
      p.clean ? 'frosty' : 'holyMolar',
      0,
      -0.23 - 0.27 * q.hit,
      0.75,
      0.18 + 0.136 * Math.sin(t * 4),
      q.open,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * 0.25 + t * 0.79) % 1;
      const side = i % 2 === 0 ? 1 : -1;
      p.pin(
        'tooth',
        side * (0.421 + 0.296 * a),
        0.255 + 0.59 * (1 - a) + 0.1 * q.press,
        0.174 + 0.061 * a,
        side * (0.16 + a * 3),
        4 * a * (1 - a),
      );
    }
    p.spit(q, ['tooth', 'droplet', 'tooth'], 0, 0.34);
  },
};

const cookout: OpeningEffect = {
  sheets: ['supper', 'diner'],
  ink: `
  vec2 b=p-vec2(0.,.205);
  cel(c,line(mirror(b),vec2(.28,.161),vec2(.453,.61))-.048,ice);
  cel(c,length(mirror(b)-vec2(.463,.608))-.096,plum);
  fill(c,length(mirror(b)-vec2(.463,.608))-.037,milk);
  float bowl=max(oval(b,vec2(.681,.44)),-b.y);
  cel(c,bowl,mix(vec3(.44,.021,.145),red,.5+.45*cos(4.*b.x+1.)));
  cel(c,oval(b,vec2(.73,.138)),dark);
  fill(c,max(oval(b,vec2(.689,.1)),abs(fract(7.*b.x)-.5)-.121),gold);
  float x=b.x+.035*sin(10.*b.y+t*7.);
  float tongue=abs(sin(9.*x+2.3*t+.57*sin(t*5.+x*4.)));
  float h=.47+pull*.161+hit*.346;
  float flame=max(abs(x)-.677,abs(b.y+.09)-.17-h*tongue*(1.-x*x*1.89));
  float hot=max(flame,b.y-.032);
  cel(c,hot,mix(red,gold,smoothstep(-.71,.126,b.y)));
  fill(c,hot+.065,lemon);
  fill(c,hot+.136,milk);
  `,
  draw(p, q) {
    const turn = q.quiet ? 0 : q.open * 6.28;
    p.pin(
      p.clean ? 'hotcakes' : 'angrySteak',
      0.079 * Math.cos(2.8 * q.t),
      -0.256 + 0.125 * q.press - 0.298 * q.hit,
      0.77 + 0.09 * q.press,
      -0.18 + 0.136 * Math.sin(4.6 * q.t) + turn,
      1,
      1 - 0.22 * q.press,
    );
    p.pin(
      'banquetFork',
      0.45,
      -0.216 - 0.184 * q.hit,
      0.656,
      -0.71 + 0.32 * q.press,
    );
    p.spit(q, ['bone', 'droplet', 'sausage'], 0.045, -0.375);
    p.throwToPony('bone', q, 0.158, -0.34, 0.37);
  },
};

const slushie: OpeningEffect = {
  sheets: ['airsick'],
  ink: `
  vec2 b=p+vec2(.0,.131);
  float wall=.441-.107*b.y;
  float cup=max(a.x-wall,abs(b.y)-.53);
  cel(c,cup,mix(ice,milk,.54+.42*cos(13.*b.x)));
  float slop=.23-.243*pull-.39*hit-.151*done+.112*sin(b.x*7.5+t*5.);
  float well=max(cup+.044,slop-b.y-.188);
  fill(c,well,mix(goo,foamTip,.51+.39*sin(b.y*18.+t*4.+b.x*7.)));
  fill(c,max(well,abs(b.y-slop+.161)-.029),lemon);
  float rotor=max(abs(b.x)-.289,abs(b.y-.407-.032*sin(t*19.))- .032);
  fill(c,rotor,dark);
  fill(c,rotor+.009,milk);
  fill(c,max(cup+.039,abs(b.x+.34-.092*b.y)-.021),milk);
  cel(c,box(b-vec2(0.,.531),vec2(.419,.067),.03),plum);
  cel(c,box(b-vec2(0.,.748),vec2(.48,.172),.109),red);
  cel(c,length(vec2(a.x-.247,b.y-.754))-.069,lemon);
  cel(c,length(vec2(b.x,b.y-.75))-.122,ice);
  fill(c,line(b,vec2(0.,.75),vec2(.07*sin(t*3.),.68))-.015,dark);
  cel(c,box(b+vec2(0.,.578+hit*.19),vec2(.56,.071),.058),orchid);
  `,
  draw(p, q) {
    const chop = Math.sin(19 * q.t);
    p.pin(
      p.clean ? 'donut' : 'brainRunner',
      0.028 * chop,
      -0.371 + 0.192 * q.press + 0.489 * q.open,
      0.66 - 0.4 * q.open,
      0.18 * Math.sin(q.t * 6),
      1 - q.open * 0.77,
      1 - 0.18 * q.press,
    );
    p.pin(
      p.clean ? 'party-cone' : 'parasol',
      0.314,
      -0.541 - 0.244 * q.hit,
      0.61,
      0.51 - 0.21 * q.hit,
      q.open,
    );
    p.spit(q, ['droplet', 'brain', 'jam'], 0, -0.27, 0.78);
    p.throwToPony('brain', q, 0, -0.628, 0.398);
  },
};

/** Metal, porcelain, liquid and fire use separate local programs. */
export const kitchen = { whirlpool, slicer, extractor, cookout, slushie };
