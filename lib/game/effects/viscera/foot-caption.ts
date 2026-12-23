import type { Text } from 'pixi.js';
import type { Foot } from '../../catalogue/shoes/footwear';
import { INK } from '../../crew/ink';
import type { ArcadeShot } from '../../crew/sightlines';
import { lowShoe, captionSide } from '../../crew/boot-pose';
import { smoothStep } from '../../weather/clock';

const soundWords: Record<Foot, string> = {
  farm: 'KERSPLAT!',
  candy: 'SQUISH!',
  carnival: 'HONK!',
  office: 'FIRED!',
  moon: 'IMPACT!',
  afterlife: 'POOF!',
  reef: 'FLUSH!',
  feast: 'BURP!',
  jurassic: 'GRONK!',
  opera: 'BRAVA!',
  gut: 'GLORP!',
  clock: 'DONG!',
  glue: 'SCHLOP!',
  chapel: 'I DO!',
  vault: 'KACHING!',
  radio: 'BWAARP!',
  hatchery: 'CRACK!',
  uranus: 'PFFFRRT!',
  morgue: 'BRRR!',
  flume: 'SPLASH!',
  aviary: 'SQUAWK!',
  crypt: 'THUD!',
  noon: 'BANG!',
  nebula: 'SIZZLE!',
  pigeon: 'TAP TAP!',
  zombie: 'KRRACK!',
  flakes: 'SCRAAAPE!',
  director: 'ACTION!',
  executive: 'ON AIR!',
};

const punchline: Record<Foot, string> = {
  farm: 'SOCK IT TO ME!',
  candy: 'GUM DISEASE!',
  carnival: 'SIZE 137!',
  office: 'SEVERANCE!',
  moon: 'ONE SMALL STEP!',
  afterlife: 'LOST SOLE!',
  reef: 'FIN-ISHED!',
  feast: 'CLOGGED!',
  jurassic: 'FOUND BIGFOOT!',
  opera: 'BREAK A LEG!',
  gut: 'TOE-XIC!',
  clock: "CLOG O'CLOCK!",
  glue: 'STUCK UP!',
  chapel: 'TILL DEATH!',
  vault: 'CASHED OUT!',
  radio: 'HEEL YEAH!',
  hatchery: "IT'S A BOOT!",
  uranus: 'HOLEY SHIT!',
  morgue: 'DEAD CHEAP!',
  flume: 'LOG JAM!',
  aviary: 'FOWL PLAY!',
  crypt: 'WRAP IT UP!',
  noon: 'BOOT HILL!',
  nebula: 'SUNNY SIDE UP!',
  pigeon: 'FANCY FEET!',
  zombie: 'WALKOUT!',
  flakes: 'FREE PARMESAN!',
  director: 'TIGHTER!',
  executive: 'CUE LAUGHTER!',
};

interface Call {
  foot: Foot;
  reduced: boolean;
  points: number;
  respond: boolean;
  jets?: boolean;
}

// Avoid the rising heel and leave its sole readable in both orientations.
function place(
  label: Text,
  frame: ArcadeShot,
  unit: number,
  scale: number,
  reach: number,
  elevated: boolean,
) {
  const { w, x, y, top, bottom } = frame;
  const beside = captionSide(frame, unit);
  const space = Math.abs(beside) || w;
  if (!beside) {
    const ceiling = y - top - unit * reach;
    scale = Math.min(scale, Math.max(0.59, ceiling / 78));
  }
  label.scale.set(scale);
  if (label.width > space * 0.925)
    label.scale.set((scale * space * 0.925) / label.width);
  const pad = label.width * 0.5 + 7;
  const rise = label.height * 0.5 + label.width * 0.046 + 3;
  const center = beside
    ? (beside > 0 ? w : 0) - beside * 0.5
    : Math.min(w - pad, Math.max(pad, x));
  const baseline = beside
    ? y - unit * (elevated ? 1.13 : 0.54)
    : y - unit * reach - rise;
  label.position.set(
    center,
    Math.max(top + rise, Math.min(bottom - rise, baseline)),
  );
}

function clearance(call: Call, age: number) {
  const jump = call.reduced
    ? 0
    : smoothStep(0.106, 0.313, age) * smoothStep(0.969, 0.712, age);
  return (lowShoe(call.foot) ? 0.829 : 1.053) + jump * 0.408;
}

function title({ foot, points }: Call, joke: boolean) {
  if (joke) return punchline[foot];
  return soundWords[foot] + (points ? ' +' + points : '');
}

/** Only the contact word receives points. A later reaction is a caption,
 * never a second receipt. Bank scores already have a dedicated readout. */
export function stompCall(
  label: Text,
  frame: ArcadeShot,
  unit: number,
  age: number,
  call: Call,
) {
  const { reduced, respond } = call;
  const joke = respond && age >= 0.258;
  const open = joke ? smoothStep(0.258, 0.34, age) : 1;
  const close = !respond || joke ? 1 : smoothStep(0.258, 0.202, age);
  const elapsed = joke ? age - 0.258 : age;
  const pop = reduced ? 0 : Math.sin(Math.PI * smoothStep(0, 0.193, elapsed));
  label.text = title(call, joke);
  label.visible = true;
  label.tint = INK.lemon;
  label.rotation = reduced ? 0 : -0.066 - pop * 0.036;
  label.alpha = open * close;
  place(
    label,
    frame,
    unit,
    Math.min(unit / 208, 1.57) * (1 + pop * 0.215),
    clearance(call, age),
    !!call.jets && !joke,
  );
  label.scale.y *= 0.12 + 0.88 * open * close;
}
