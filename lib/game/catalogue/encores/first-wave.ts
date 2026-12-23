import type { WorldId } from '../../content';
import { CATASTROPHES, type Mechanism } from '../catastrophes';
import { KITS, isKitWorld } from '../kits';

/** Initial box in pixels before fitting a boss to its outlined collider. */
export const BOSS_BOX = { w: 190, h: 180 };

/** The heavy machine that stalks the wreck in each world. */
export function bossPart(world: WorldId) {
  if (isKitWorld(world)) return KITS[world].boss;
  return (
    {
      farm: 'baler',
      candy: 'jaws',
      carnival: 'piano',
      office: 'officeGoose',
      moon: 'ufo',
      afterlife: 'reaper',
    } as const
  )[world];
}

/** Start position and painted size, in pixels, of hazard prop `index`. */
function hazardSpot(mechanism: Mechanism, index: number) {
  if (mechanism === 'fence')
    return { x: 120 + index * 45, y: -75, w: 24, h: 170 };
  const y = -20 - Math.floor(index / 3) * 58;
  if (mechanism === 'swarm') return { x: 180 + index * 62, y, w: 58, h: 58 };
  return { x: 160 + (index % 3) * 65, y, w: 58, h: 58 };
}

type Prop = ReturnType<typeof hazardSpot> & { part: string; dx: number };

/** The waiting gauntlet in local pixels, in solver insertion order.
 * The moving flock enters at the same velocity as the physical bodies. */
export function firstWave(world: WorldId, disaster: number, sheep: boolean) {
  const spec = CATASTROPHES[world][disaster % 4];
  if (!spec) throw new Error('Missing hazard wave for ' + world);
  const props: Prop[] = [];
  const dx = spec.mechanism === 'swarm' ? -160 : 0;
  for (let i = 0; i < spec.count; i++) {
    const spot = hazardSpot(spec.mechanism, i);
    props.push({ ...spot, part: spec.prop, dx });
  }
  for (let i = 0; i < 4; i++)
    props.push({
      part: i % 2 ? 'bone' : 'helmet',
      x: 420 + i * 85,
      y: -25,
      w: 45,
      h: 38,
      dx: 0,
    });
  if (sheep)
    for (let i = 0; i < 3; i++)
      props.push({
        part: 'sheep',
        x: 80 + i * 90,
        y: -80,
        w: 75,
        h: 68,
        dx: 0,
      });
  return props;
}
