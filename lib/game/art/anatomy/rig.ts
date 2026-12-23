import { LEG_HIPS } from '../geometry';
import { cutaways, scraps } from '../../crash/injury/atlas';
import { anatomyTracks } from './acts';
import { joints, bindTumble, divideFlank } from './mesh';

type Shape = ReturnType<typeof bindTumble>['flank'];
type Garment = Record<string, Shape & { path: string }>;

function wardrobe(mesh: Shape, names: readonly string[]): Garment {
  return Object.fromEntries(
    names.map((name) => [name, { ...mesh, path: 'anatomy-' + name }]),
  );
}

/** Only the split flank changes vertex topology between paintings.
 * The same bind coordinates and tracks go to Pixi and the Spine editor. */
export function anatomyRig() {
  const skins = bindTumble();
  const poses = Array.from({ length: 18 }, (_, i) => 'flank' + i);
  const organs = Array.from({ length: 18 }, (_, i) => 'organ' + i);
  const flank = wardrobe(skins.flank, poses);
  const attachments: Record<string, Garment> = {
    flank,
    tail: wardrobe(skins.tail, ['brush']),
    ribbon: wardrobe(skins.ribbon, scraps),
    spray: wardrobe(skins.spray, scraps),
    guest: wardrobe(skins.guest, organs),
  };
  for (const id of cutaways)
    Object.assign(flank, wardrobe(divideFlank(id), [id]));
  const slots: { name: string; bone: string; attachment?: string }[] = [
    { name: 'tail', bone: 'tail', attachment: 'brush' },
    { name: 'spray', bone: 'pore' },
  ];
  for (const [i, { key }] of LEG_HIPS.entries()) {
    const surface = skins.shanks[i];
    if (!surface) throw Error('Missing leg bind');
    attachments[key] = wardrobe(surface, scraps.slice(0, 6));
    slots.push({ name: key, bone: key, attachment: 'nick' });
  }
  slots.push(
    { name: 'flank', bone: 'ribs', attachment: 'flank0' },
    { name: 'ribbon', bone: 'seam' },
    { name: 'guest', bone: 'guest' },
  );
  // Match the in-game painting order exactly, including the near pair.
  const far = slots.filter((s) => s.name.endsWith('Leg1'));
  const near = slots.filter((s) => s.name.endsWith('Leg2'));
  const layers = [
    ...slots.slice(0, 2),
    ...far,
    ...slots.slice(6, 7),
    ...near,
    ...slots.slice(7),
  ];
  return {
    skeleton: {
      spine: '4.2.00',
      x: -170,
      y: -140,
      width: 340,
      height: 280,
      images: './images/',
    },
    bones: joints,
    slots: layers,
    skins: [{ name: 'default', attachments }],
    animations: anatomyTracks(),
  };
}
