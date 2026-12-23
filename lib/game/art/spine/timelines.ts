import { LEG_HIPS } from '../geometry';
import sheet from './buttercup.json';
import { SkeletonPose } from './skeleton';

type Hoof = (typeof LEG_HIPS)[number]['key'];
type Slot = { attachment: { time: number; name: string }[] };
type Slots = Partial<Record<Hoof, Slot>>;

// A scratch skeleton per JS realm. Every named sample resets all joints
// and returns its own small set of blend channels, never a live bone.
const rig = new SkeletonPose(sheet);
const head = rig.bone('head');
const tail = rig.bone('tail');
const body = rig.bone('body');
const swish = rig.bone('swish');
const curl = rig.bone('curl');
const ribs = rig.bone('diaphragm');
const hips = LEG_HIPS.map(({ key }) => ({
  key,
  swing: rig.bone(key),
  knee: rig.bone(key + 'Knee'),
}));
const art = sheet.skins[0]?.attachments;
if (!art) throw Error('Missing Buttercup skin');

/** The neck and tail hinges are in the setup pose, in torso pixels. */
export const neck = {
  x: head.x,
  y: head.y,
  dx: art.head.head.x,
  dy: -art.head.head.y,
};
/** Anchor the loose locks just inside the rump. */
export const rump = {
  x: tail.x,
  y: tail.y,
  dx: art.tail.tail.x,
  dy: -art.tail.tail.y,
};

function bent(slot: Slot | undefined, t: number) {
  if (!slot) return false;
  const keys = slot.attachment;
  let i = keys.length - 1;
  while (i > 0 && (keys[i]?.time ?? 0) > t) i--;
  return keys[i]?.name === 'bentLeg';
}

/** Named Spine actions play on recorded time or distance. Keep all four
 * knees independent of the hip angles during a crossfade. */
export function sample(name: keyof typeof sheet.animations, t: number) {
  const play = sheet.animations[name];
  const slots: Slots | undefined = 'slots' in play ? play.slots : undefined;
  rig.local(name, t);
  let folded = 0;
  const legs: number[] = [];
  const bend = [swish.angle, curl.angle, ribs.dy];
  for (const hip of hips) {
    if (bent(slots?.[hip.key], t)) folded |= 1 << legs.length;
    legs.push(hip.swing.angle);
    bend.push(hip.knee.dx);
  }
  return {
    legs,
    bend,
    folded,
    body: body.angle,
    head: head.angle,
    tail: tail.angle,
    x: head.dx,
    y: head.dy,
  };
}
