import { LEG_HIPS } from '../geometry';
import sheet from './buttercup.json';

type Hoof = (typeof LEG_HIPS)[number]['key'];
type Turn = { time: number; value: number };
type Slide = { time: number; x: number; y: number };
type Switch = { time: number; name: string };
type Slot = { attachment: Switch[] };

// Only the channels authored in buttercup.json. Every rotation and slide has
// a zero key and linear interpolation. Attachments always change on a key.
interface Act {
  bones: Partial<Record<Hoof | 'body', { rotate: Turn[] }>> & {
    head: { rotate: Turn[]; translate: Slide[] };
    tail: { rotate: Turn[] };
  };
  slots?: Partial<Record<Hoof, Slot>>;
}

const plays: Record<keyof typeof sheet.animations, Act> = sheet.animations;
const radians = -Math.PI / 180;

function socket(name: 'head' | 'tail') {
  const bone = sheet.bones.find((b) => b.name === name);
  const art = sheet.skins[0]?.attachments;
  if (!art || !bone?.x || !bone.y) throw Error('Missing joint ' + name);
  const region = name === 'head' ? art.head.head : art.tail.tail;
  return { x: bone.x, y: -bone.y, dx: region.x, dy: -region.y };
}

/** Joint in body coordinates and offset to the centre of its painting. */
export const neck = socket('head');
/** The tail hinges just inside the rump, above the centre of its sprite. */
export const rump = socket('tail');

function key(keys: { time: number }[], t: number) {
  let i = keys.length - 1;
  while (i > 0 && (keys[i]?.time ?? 0) > t) i--;
  return i;
}

function angle(keys: Turn[], t: number) {
  const i = key(keys, t);
  const a = keys[i],
    b = keys[i + 1];
  if (!a) throw Error('Missing rotation key');
  if (!b) return a.value * radians;
  const u = (t - a.time) / (b.time - a.time);
  return (a.value + (b.value - a.value) * u) * radians;
}

/** Sample the Spine 4.2 channels directly on the recorded clock. Only the
 * current pose is allocated. No skeleton, player or playback cursor survives
 * a frame, so live and rewind cannot perturb each other's footfalls. */
export function sample(name: keyof typeof plays, t: number) {
  const { bones, slots } = plays[name];
  const slide = bones.head.translate;
  const i = key(slide, t);
  const a = slide[i];
  if (!a) throw Error('Missing neck key');
  const b = slide[i + 1] ?? a;
  const u = a === b ? 0 : (t - a.time) / (b.time - a.time);
  let folded = 0;
  const legs: number[] = [];
  for (const hip of LEG_HIPS) {
    const slot = slots?.[hip.key]?.attachment;
    if (slot && slot[key(slot, t)]?.name === 'bentLeg')
      folded |= 1 << legs.length;
    const bone = bones[hip.key];
    legs.push(bone ? angle(bone.rotate, t) : 0);
  }
  return {
    legs,
    folded,
    body: bones.body ? angle(bones.body.rotate, t) : 0,
    head: angle(bones.head.rotate, t),
    tail: angle(bones.tail.rotate, t),
    x: a.x + u * (b.x - a.x),
    y: -a.y - u * (b.y - a.y),
  };
}
