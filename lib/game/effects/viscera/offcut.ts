import { Container, type Texture } from 'pixi.js';
import { Regions } from '../../art/spine/regions';
import type { WorldId } from '../../content';
import type { ArcadeShot } from '../../crew/sightlines';
import { smoothStep } from '../../weather/clock';
import { Players } from '../gear/players';
import { backsplash } from '../splatter/landing';
import { blood } from '../splatter/liquids';
import { FluidPool } from '../splatter/pool';
import { offcutRig } from './offcut-rig';
import { fibre } from './spill';

type Bone = ReturnType<Regions['pose']['bone']>;
type Art = Record<string, Texture>;

function actors(stage: Container, art: Art) {
  const wet = new FluidPool(1);
  const spray = new Players(art);
  stage.addChild(wet.view);
  return { wet, spray };
}

// Keep both sprite pools when the next course gets a different skeleton.
// The tendons belong in front of the face and behind the flying pupils.
function rigFor(
  stage: Container,
  art: Art,
  world: WorldId,
  spray: Players,
  previous?: Regions,
) {
  spray.view.removeFromParent();
  previous?.destroy({ children: true });
  const rig = offcutRig(world);
  const puppet = stage.addChild(new Regions(rig));
  puppet.dress(art);
  puppet.addChildAt(spray.view, 2);
  return { world, puppet, paired: rig.paired };
}

// The eye pulls a sticky cord out of its own moving socket. Neither endpoint
// is a screen-space offset. Both follow the same bones as the picture.
function nerve(p: Players, socket: Bone, eye: Bone, age: number) {
  const dx = eye.x - socket.x,
    dy = eye.y - socket.y;
  const pull =
    smoothStep(16, 62, Math.hypot(dx, dy)) * smoothStep(0.05, 0.52, eye.scaleY);
  if (!pull) return;
  const bend = 0.133 * pull * Math.cos((age - 0.56) * 22);
  const width = (9.5 - 4.4 * pull) * smoothStep(0, 0.38, pull);
  p.print('clot', socket.x, socket.y, 58 * pull, -0.38);
  let px = 0,
    py = 0;
  for (let i = 1; i <= 4; i++) {
    const u = i / 4;
    const curve = (1 - u) * u * 4 * bend;
    const x = dx * u - dy * curve,
      y = dy * u + dx * curve;
    const r = width * (1 + 1.9 * Math.abs(u - 0.65));
    fibre(
      p,
      socket.x + px,
      socket.y + py,
      x - px,
      y - py,
      r,
      Math.min(1, 3 * pull),
    );
    if (i === 2)
      p.print(
        'droplet',
        socket.x + x,
        socket.y + y + 7,
        32 * pull,
        0.18,
        1,
        1,
        1.12,
      );
    px = x;
    py = y;
  }
  const t = age - 0.53;
  const n = p.density < 0.54 ? 1 : 3;
  if (t < 0 || t > 0.28) return;
  for (let i = 0; i < n; i++) {
    const u = t - i * 0.027;
    const vx = -390 + 94 * i,
      vy = -441 + 247 * i;
    p.print(
      'droplet',
      socket.x + vx * u,
      socket.y + (vy + 1190 * u) * u,
      pull * (26 + 5 * i),
      -Math.atan2(vx, vy + 2380 * u),
    );
  }
}

/** A real stomp squeezes the pile into a different living souvenir in
 * each venue. The rig, pools and artwork are all shared across seeks. */
export class Offcut {
  readonly view = new Container({ label: 'offcut', visible: false });
  private readonly art: Art;
  private cast?: ReturnType<typeof actors>;
  private rig?: ReturnType<typeof rigFor>;

  constructor(art: Art) {
    this.art = art;
  }

  available(world: WorldId) {
    return !!(
      this.art['offcut-' + world] &&
      this.art['joint-' + world] &&
      this.art.eye
    );
  }

  draw(
    frame: ArcadeShot,
    world: WorldId,
    age: number,
    density: number,
    unit: number,
    seed: number,
  ) {
    const { view, art } = this;
    if (age < 0.17 || age >= 0.838) return;
    this.cast ??= actors(view, art);
    const { wet, spray } = this.cast;
    if (world !== this.rig?.world)
      this.rig = rigFor(view, art, world, spray, this.rig?.puppet);
    const { puppet, paired } = this.rig;
    const { pose } = puppet;
    const size = unit * 0.288;
    const press = smoothStep(0.725, 0.838, age);
    view.visible = true;
    view.scale.set(
      (size * (1 + press * 0.49)) / 256,
      (size * (1 - press * 0.98)) / 256,
    );
    view.position.set(frame.x - 0.111 * unit, frame.y - 0.018 * unit);
    const time = (age - 0.17) * 1.28 + 0.17;
    pose.apply('pop', time);
    pose.apply(world, time, 1, true);
    puppet.resolve();
    wet.begin();
    const t = time - 0.239;
    if (t > 0)
      wet.add(
        blood,
        { x: 0, y: 8, zoom: 1.25, time, screen: size / 256 },
        (pour) => backsplash(pour, { t, seed, power: 1, y: -7 }, 0, 1),
      );
    wet.end();
    spray.begin(density, false);
    if (paired) nerve(spray, pose.bone('farSocket'), pose.bone('other'), time);
    nerve(spray, pose.bone('tendon'), pose.bone('eye'), time);
    spray.end();
  }
}
