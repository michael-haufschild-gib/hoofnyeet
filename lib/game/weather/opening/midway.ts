import type { OpeningEffect } from './actors';

const screening: OpeningEffect = {
  sheets: ['haberdashery', 'giblets'],
  ink: `
  vec2 b=p+vec2(.094,.043);
  float screen=box(b,vec2(.574,.462),.145);
  cel(c,box(p+vec2(0.,.03),vec2(.841,.592),.173),mix(plum,orchid,.56-.42*p.y));
  cel(c,screen-.061,foam);
  fill(c,screen-.024,dark);
  float glass=soft(screen);
  float beam=.373*sin(t*3.64+done*2.14);
  float pass=abs(beam-b.y);
  c*=1.-glass*.91;
  float rows=abs(fract(b.y*26.)-.5);
  float scan=1.-smoothstep(.006,.126,pass);
  float trace=rows<.125?.14:0.;
  coat(c,mix(lake,foam,scan),glass*(trace+.27+.39*scan));
  fill(c,max(screen,pass-.008),milk);
  float lost=abs(fract((b.y+.022*sin(18.*b.x-12.*t))*6.)-.5);
  coat(c,ice,glass*step(lost,.038)*(.17+.81*hit));
  cel(c,length(vec2(p.x-.65,p.y+.33))-.101,lemon);
  fill(c,line(p,vec2(.598,-.367),vec2(.709,-.286))-.016,dark);
  float light=length(vec2(p.x-.65,p.y+.073))-.066;
  cel(c,light,mix(lime,red,done));
  float vent=box(p-vec2(.65,.194),vec2(.091,.149),.018);
  fill(c,max(vent,abs(fract(p.y*13.)-.5)-.196),dark);
  `,
  draw(p, q) {
    const beam = Math.sin(q.t * 3.64 + q.open * 2.14);
    const lit = Math.max(q.open, 0.5 + 0.49 * beam);
    const y = -0.035 + q.press * 0.055;
    p.behind('proud', -0.094, y, 0.932, -0.05, 1 - lit);
    p.behind(p.clean ? 'alarmed' : 'cleanBones', -0.094, y, 0.932, -0.05, lit);
    p.pin(
      'goatDoc',
      0.598,
      0.453 + 0.036 * beam - 0.19 * q.hit,
      0.626,
      0.154 + 0.217 * q.hit,
    );
    p.spit(q, ['bone', 'tooth', 'eye'], 0, 0.041);
  },
};

// The two dental plates meet on opposite sides of the bee. Their centre
// line is also the centre of the contracting shader cavity.
const flytrap: OpeningEffect = {
  sheets: ['menagerie'],
  ink: `
  float bite=.23+.089*cos(t*4.2)-.102*pull-.137*done;
  vec2 b=p-vec2(.0,-.165+.071*pull);
  float bend=.095*sin(t*3.6+p.y*6.);
  vec2 stem=vec2(p.x-bend,p.y);
  cel(c,box(stem-vec2(.0,.495),vec2(.075,.33),.071),lime);
  float leaf=oval(spin(vec2(abs(stem.x)-.224,p.y-.558),-.52),vec2(.296,.099));
  cel(c,leaf,mix(lime,foam,.34));
  float bud=oval(b,vec2(.69,.424+bite));
  float tooth=max(0.,cos(11.*atan(b.y,b.x+.0001)));
  cel(c,bud-.081*tooth,lime);
  cel(c,bud+.079,red);
  cel(c,bud+.134,plum);
  float tongue=oval(b-vec2(.0,.188+bite*.39),vec2(.332,.111));
  fill(c,max(tongue,bud+.128),bubble);
  fill(c,max(abs(b.x)-.014,tongue+.036),red);
  `,
  draw(p, q) {
    const y = -0.165 + 0.071 * q.press;
    const bite =
      0.23 + 0.089 * Math.cos(q.t * 4.2) - 0.102 * q.press - 0.137 * q.open;
    const gap = Math.max(0.062, bite);
    p.pin(
      'bumble',
      0.35 * Math.sin(q.t * 2.7) * (1 - q.press),
      y - 0.072 * Math.sin(q.t * 4),
      0.38 + 0.11 * q.press,
      q.t * 0.21,
      1 - q.open,
    );
    p.pin('upperBite', 0, y - 0.142 - gap, 0.944, 0.046 * Math.cos(q.t * 4));
    p.pin('lowerBite', 0, y + 0.116 + gap, 0.974, -0.056 * Math.cos(q.t * 4));
    p.spit(q, ['droplet', 'wing-left', 'tooth'], 0, y);
    p.throwToPony('tooth', q, 0.185, y, 0.318);
  },
};

const twister: OpeningEffect = {
  sheets: ['laboratory'],
  ink: `
  float s=clamp(.5-.5*p.y,.0,1.);
  float bend=.19*sin(t*2.1+3.*s);
  float radius=.093+.81*s*s+.18*hit;
  vec2 b=vec2((p.x-bend)/radius,p.y);
  float turn=b.y*4.12-.51*cos(b.x*1.7)-t*.923;
  float f=fract(turn);
  float rim=abs(b.x)-.91-.094*cos(f*PI*2.);
  float d=max(rim*radius,abs(b.y)-.805);
  float bands=smoothstep(.0,.31,f)*(1.-smoothstep(.53,.973,f));
  vec3 cloud=mix(orchid,ice,.22+.52*s);
  cloud=mix(cloud, milk, bands*(.56+.36*sin(2.*b.x+t*4.6)));
  cel(c,d,cloud);
  fill(c,max(d+.031,abs(f-.016)-.043),plum);
  fill(c,max(d+.064,abs(f-.323)-.028),milk);
  glint(c,p-vec2(.255,-.387),.075+.021*sin(t*5.));
  `,
  draw(p, q) {
    const cycle = 2.86 * q.t + 1.17 * q.open;
    const dx = 0.387 * Math.sin(cycle);
    const whir = 0.053 * Math.cos(cycle * 2);
    p.pin(
      'astroCow',
      dx * (1 - 0.51 * q.press),
      -0.273 + whir - 0.156 * q.hit,
      0.871 + 0.132 * Math.cos(cycle),
      0.312 * Math.sin(cycle) + 3.54 * q.hit,
      1 - q.open,
    );
    p.pin(
      p.clean ? 'moonique' : 'milkBlob',
      dx,
      -0.297 + whir - 0.162 * q.hit,
      0.753 + 0.22 * q.hit,
      -0.29 + 0.43 * Math.cos(cycle),
      q.open,
    );
    p.pin(
      'hay',
      -0.548 * Math.sin(cycle + 0.54),
      0.12 + whir,
      0.316,
      0.467 + q.t * 3,
    );
    p.pin(
      'milkBlob',
      0.347 * Math.sin(cycle + 0.39),
      0.511 + whir,
      0.252,
      -q.t * 2,
    );
    p.spit(q, ['milkBlob', 'wedge', 'bone'], 0.05, -0.272);
    p.throwToPony('wedge', q, 0.0, -0.19, 0.41);
  },
};

const frosting: OpeningEffect = {
  sheets: ['riot'],
  ink: `
  vec2 b=vec2(p.x,p.y-.026-.165*pull+.114*hit);
  float width=.437+.082*pull;
  float bottom=box(b-vec2(0.,.348),vec2(.704,.234),.093);
  float top=box(b+vec2(0.,.024),vec2(width,.18),.058);
  cel(c,oval(b-vec2(.0,.582),vec2(.831,.111)),ice);
  cel(c,bottom,mix(orchid,bubble,.49+.36*cos(b.x*4.)));
  fill(c,max(bottom+.026,abs(b.y-.429)-.027),milk);
  float sprinkle=.061*sin(22.*b.x+t*2.45);
  cel(c,max(bottom,b.y-.261+sprinkle),mix(milk,goo,done*.72));
  cel(c,top,coral);
  float icing=b.y+.073-.049*cos(16.*b.x+t*1.9);
  cel(c,max(top,icing),milk);
  vec2 wick=vec2(a.x-.283,b.y+.315);
  cel(c,box(wick,vec2(.054,.154),.026),
    mix(red,milk,step(.5,fract((wick.y+wick.x)*17.))));
  vec2 flame=wick+vec2(.018*sin(t*6.),.218);
  float f=oval(flame,vec2(.064,.108+.018*cos(t*9.)));
  cel(c,f,gold);
  fill(c,f+.031,milk);
  `,
  draw(p, q) {
    const y = 0.042 + 0.165 * q.press - 0.114 * q.hit;
    p.pin(
      'pieClown',
      0,
      y - 0.048 - 0.506 * q.open,
      0.915 + 0.171 * q.hit,
      0.127 * Math.sin(q.t * 3.3) - 0.288 * q.hit,
      q.open,
      1 - 0.14 * q.hit,
    );
    p.pin(
      'panicEgg',
      0,
      y - 0.394 - 0.41 * q.hit,
      0.406,
      0.116 * Math.sin(4 * q.t),
      1 - q.open,
    );
    p.pin('grinFace', 0, y + 0.259, 0.321, -0.089);
    p.spit(q, ['jam', 'droplet', 'donut'], 0.01, y - 0.093);
    p.throwToPony('cake', q, -0.076, y - 0.16, 0.54);
  },
};

const fuse: OpeningEffect = {
  sheets: ['birdbrain'],
  ink: `
  vec2 b=spin(p+vec2(.13,-.111),-.183);
  float dy=.066*sin(9.*b.x-3.*t);
  float cord=abs(b.y+.138-dy);
  float end=.875-.393*pull;
  cel(c,max(cord-.021,max(b.x-end,.191-b.x)),milk);
  vec2 spark=b-vec2(end,.066*sin(9.*end-3.*t)-.138);
  float ray=pow(.5+.5*sin(atan(spark.y,spark.x+.0002)*9.+t*7.),2.);
  float r=length(spark);
  fill(c,r-(.103+.127*ray),red);
  fill(c,r-(.052+.126*ray),gold);
  fill(c,r-.066,milk);
  float body=box(b,vec2(.446,.239),.061);
  cel(c,body,mix(red,coral,.5+.43*cos(b.y*16.+.9)));
  cel(c,oval(b,vec2(.203,.151)),lemon);
  float stripes=abs(fract((b.y+b.x)*7.)-.5)-.316;
  fill(c,max(max(stripes,.254-abs(b.x)),body+.021),plum);
  fill(c,box(b,vec2(.117,.017),.016),red);
  fill(c,box(b,vec2(.018,.099),.014),red);
  glint(c,b-vec2(-.371,-.147),.084+.027*cos(t*5.));
  vec2 fire=p+vec2(.03,.067);
  float linework=.5+.5*sin(12.*atan(fire.y,fire.x+.001)+.48*t);
  float burst=length(fire)-hit*(.647+.283*linework);
  coat(c,dark,soft(burst-.035)*hit);
  coat(c,gold,soft(burst)*hit);
  coat(c,milk,soft(burst+.132)*hit);
  `,
  draw(p, q) {
    const y = -0.43 + 0.077 * q.press;
    p.pin(
      'peacock',
      -0.14,
      y + 0.045 * Math.cos(q.t * 4),
      0.819,
      0.062 * Math.sin(q.t * 5),
      1 - q.open,
    );
    p.pin(
      p.clean ? 'aquaPenguin' : 'plucked',
      -0.093,
      y - 0.128 * q.hit,
      0.754,
      0.126 + 0.333 * q.hit,
      q.open,
    );
    p.pin('quill', -0.571, 0.183 + 0.29 * q.open, 0.46, 0.52 + q.open * 3.4);
    p.spit(q, ['wing-right', 'quill', 'droplet'], 0, -0.325);
    p.throwToPony('quill', q, 0.23, -0.196, 0.46);
  },
};

/** Five different silhouettes. The monitor's specimen moves behind the glass. */
export const midway = { screening, flytrap, twister, frosting, fuse };
