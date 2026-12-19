import type { GameState } from '../game-state';
import type { CarnageLog } from '../crash/log';
import { looseProp, SCALE, type CrashStage } from '../crash/stage';
import { trigger, type Oddity } from './cues';

/** Only the crash owner can award points, emit cues and release real props. */
export interface Rig {
  readonly stage: CrashStage;
  readonly log: CarnageLog;
  readonly s: GameState;
}

/** Earn the bonus on exactly the same tick as the picture that announces it. */
export function reward(rig: Rig, item: Oddity, points = 0, power = 1) {
  rig.log.havoc += points;
  trigger(rig.log, item, rig.stage.elapsed, power, points);
}

const gearLines = {
  frog: [
    'YOU MAY NOW LICK THE BRIDE.',
    'THAT’S THE VICAR.',
    'THE VICAR’S LICKING BACK.',
    'THE FONT’S FULL OF TADPOLES.',
  ],
  carbon: [
    'ONE COPY FOR YOU. ONE FOR THE CORONER.',
    'TRAY TWO’S SPITTING TEETH.',
    'PAPER JAM. PULL THE TONGUE.',
    'OUT OF HORSE.',
  ],
  flush: [
    'THE WATER IN THIS TOILET IS SAFE TO DRINK.',
    'UPDATE. THE DUCK SHAT IN IT.',
  ],
  tram: [
    'MIND THE GAP BETWEEN YOUR RIBS.',
    'THIS SERVICE TERMINATES IN YOUR ARSE.',
  ],
  dentures: ['SHE LEFT THE REST OF HER TEETH AT HOME.'],
} satisfies Partial<Record<Oddity, string[]>>;

/** The same prop receipt drives its next line. The three denture
 * bites land in under a second, so leave one line (or a rider's score) up. */
export function announceGear({ log, s }: Rig, item: keyof typeof gearLines) {
  const take =
    (s.contentVersion ?? 0) < 10
      ? 1
      : (log.gearCues?.reduce((n, cue) => n + Number(cue.item === item), 0) ??
        0);
  const line = gearLines[item][take - 1];
  if (line) log.announce(line);
}

/** Drop a shower in the reference frame of the actual controlled body. */
export function scatter(stage: CrashStage, part: string, count: number) {
  const lead = stage.focus;
  const center = lead.translation();
  const hatched = part === 'panicEgg';
  const size = hatched ? 62 : 86;
  for (let i = 0; i < count; i++) {
    const n = i - (count - 1) / 2;
    const piece = stage.spawn(
      part,
      center.x * SCALE + size * n * 1.13,
      center.y * SCALE - (hatched ? 100 : 350) - Math.abs(n) * 56,
      size,
      size,
    );
    piece.activated = true;
    piece.body.setLinvel(
      {
        x: Math.min(32, lead.linvel().x) + 4 * n,
        y: hatched ? -16 + Math.abs(n) : 19,
      },
      true,
    );
    piece.body.setAngvel(n * 5, true);
  }
}

/** An articulate bus is not required to stop at a pig crossing. */
export function commute(rig: Rig) {
  const { stage, log } = rig;
  const p = stage.focus.translation();
  const bus = stage.spawn(
    'gear/tram',
    p.x * SCALE - 210,
    Math.min(-114, p.y * SCALE),
    204,
    204,
  );
  bus.activated = true;
  bus.body.setLinvel(
    { x: Math.min(58, stage.focus.linvel().x + 38), y: -3 },
    true,
  );
  stage.propel(13, 9, 29);
  reward(rig, 'tram');
  log.emit('honk', undefined, undefined, 0.67);
  announceGear(rig, 'tram');
}

/** Sideways current that only grabs loose props. Bound the velocity increment
 * directly so a tooth and a heavy piano both spin around the same drain. */
export function drain(stage: CrashStage, dt: number) {
  const p = stage.focus.translation();
  for (const piece of stage.pieces.values()) {
    if (!looseProp(stage, piece)) continue;
    const q = piece.body.translation();
    const x = p.x - q.x,
      y = p.y - q.y;
    const d = Math.hypot(x, y);
    if (d < 0.2 || d > 19) continue;
    const v = piece.body.linvel();
    piece.activated = true;
    const force = (dt * 47) / d;
    const damp = Math.max(0, 1 - dt * 2);
    piece.body.setLinvel(
      {
        x: v.x * damp + (x - y * 0.7) * force,
        y: v.y * damp + (y + x * 0.7) * force,
      },
      true,
    );
  }
}
