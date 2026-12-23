import { Graphics } from 'pixi.js';
import { KITS } from '../../catalogue/kits';
import { bossQuota } from './portrait';
import type { CrashFrame } from '../../catalogue/wreck';
import type { WorldId } from '../../content';
import { BOSS_CHEER_LIFE, bossEase } from '../../effects/motion/boss-motion';
import { bossSeat, inSight } from './seat';
import { INK } from '../ink';
import type { ArcadeShot } from '../sightlines';

const cameo: Record<WorldId, string> = {
  farm: 'offended-head',
  candy: 'goose',
  carnival: 'ghost-head',
  office: 'copier',
  moon: 'brain',
  afterlife: 'swimring',
  reef: KITS.reef.bonus,
  feast: KITS.feast.bonus,
  jurassic: KITS.jurassic.guest,
  opera: KITS.opera.stage,
  gut: KITS.gut.bonus,
  clock: KITS.clock.guest,
  glue: KITS.glue.guest,
  chapel: KITS.chapel.guest,
  vault: KITS.vault.guest,
  radio: KITS.radio.bonus,
  hatchery: KITS.hatchery.guest,
  uranus: KITS.uranus.guest,
  morgue: KITS.morgue.bonus,
  flume: KITS.flume.guest,
  aviary: KITS.aviary.bonus,
  crypt: KITS.crypt.guest,
  noon: KITS.noon.bonus,
  nebula: KITS.nebula.bonus,
};

/** A small TV can show only the boss and the last actor in the joke. */
export function winner(world: WorldId, gentle: boolean) {
  if (gentle) {
    if (world === 'farm') return 'goose';
    if (world === 'moon') return 'donut';
    if (world === 'carnival') return 'ghost';
  }
  return cameo[world];
}

function winningHit(wreck: CrashFrame, id: number) {
  return wreck.carnage?.cues.find(
    (c) => c.kind === 'boss' && c.cutaway && c.bodyId === id,
  )?.at;
}

function lastGuest(wreck: CrashFrame, id: number, at: number) {
  const call = wreck.show?.lastCall;
  if (!wreck.show?.bank || call?.at !== at || call.bossId !== id) return;
  return call.friend;
}

/** Only the quota crossing owns the check. More collisions can earn points
 * without restarting the animation or taking over the next action prompt. */
export function recentHit(
  shot: ArcadeShot,
  wreck: CrashFrame,
  world: WorldId,
  contentVersion?: number,
) {
  const contact = wreck.bossHit;
  if (
    !contact ||
    wreck.time < contact.at ||
    wreck.time - contact.at >= BOSS_CHEER_LIFE
  )
    return;
  const goal = bossQuota(world, contentVersion);
  const won = contact.hits >= goal;
  const at = won ? winningHit(wreck, contact.id) : contact.at;
  if (at === undefined) return;
  const age = wreck.time - at;
  const life = won ? BOSS_CHEER_LIFE : 0.56;
  if (age < 0 || age >= life) return;
  const boss = wreck.bodies.find((b) => b.id === contact.id && b.boss);
  if (!boss) return;
  const x = shot.x + (boss.x - wreck.focusX) * shot.zoom;
  const y = shot.y + (boss.y - wreck.focusY) * shot.zoom;
  const here = inSight(shot, x, y);
  return {
    x,
    y,
    boss,
    here,
    goal,
    hits: Math.min(goal, contact.hits),
    guest: lastGuest(wreck, contact.id, at),
    won,
    age,
    life,
  };
}

/** One distinct impact on the simulation clock. */
export type BossHit = NonNullable<ReturnType<typeof recentHit>>;

function clamp(n: number, low: number, high: number) {
  return Math.max(low, Math.min(high, n));
}

/** A small impact seal. A held score never rebuilds its line work. */
export class BossStamp extends Graphics {
  private score = 0;
  private quota = 0;
  constructor() {
    super({ label: 'boss-hit', visible: false, eventMode: 'none' });
  }

  private mark(won: boolean) {
    this.clear();
    this.label = won ? 'boss-check' : 'boss-hit';
    const rim = won ? INK.lime : INK.lemon;
    this.star(0, -5, 10, 33, 27, 0.1)
      .fill(rim)
      .stroke({ color: INK.plum, width: 4, join: 'round' });
    this.circle(0, -5, 21)
      .fill(INK.plum)
      .stroke({ color: INK.cream, width: 2 });
    if (won) {
      this.moveTo(-12, -6)
        .lineTo(-3, 3)
        .lineTo(13, -14)
        .stroke({ color: rim, width: 7, cap: 'round', join: 'round' });
    } else {
      this.poly([
        -4, -19, 10, -19, 2, -7, 12, -7, -7, 10, -3, -2, -12, -2,
      ]).fill(rim);
    }
    const width = 11 * this.quota + 5;
    this.roundRect(-width / 2, 18, width, 15, 7).fill(INK.plum);
    for (let i = 0; i < this.quota; i++) {
      const x = (i - (this.quota - 1) / 2) * 11;
      this.circle(x, 25.5, 4).fill(i < this.score ? rim : 0x795679);
    }
  }

  /** Attach above a visible boss, or to the lower corner of a distant TV. */
  draw(
    shot: ArcadeShot,
    hit: BossHit,
    reduced: boolean,
    screen?: { x: number; y: number; scale: { x: number } },
  ) {
    const { age, life, won, goal, hits } = hit;
    if (hits !== this.score || goal !== this.quota) {
      this.score = hits;
      this.quota = goal;
      this.mark(won);
    }
    const pulse = reduced ? 0 : Math.sin(Math.min(1, age / 0.21) * Math.PI);
    this.visible = true;
    this.rotation = reduced ? 0 : 0.11 * (1 - pulse * 2);
    this.alpha = reduced ? 1 : bossEase((life - age) / 0.13);
    const size =
      (screen?.scale.x ?? clamp(shot.w / 465, 0.66, 1.12)) * (1 + pulse * 0.16);
    this.scale.set(size);
    if (screen) {
      this.position.set(
        screen.x + 56 * screen.scale.x,
        screen.y + 33 * screen.scale.x,
      );
      return;
    }
    this.place(shot, hit, size);
  }

  private place(shot: ArcadeShot, hit: BossHit, size: number) {
    const pad = 46 * size + 3;
    const { buttons } = shot;
    const y = clamp(
      hit.y - hit.boss.h * shot.zoom * 0.46 - (shot.wager ? pad : 5),
      shot.top + pad,
      shot.bottom - pad,
    );
    const inset =
      buttons && y + pad > buttons.top && y - pad < buttons.bottom
        ? buttons.inset
        : 0;
    const side = hit.x < shot.x ? -1 : 1;
    const x = hit.x + side * hit.boss.w * shot.zoom * 0.26;
    if (shot.wager) {
      // A boost can sweep the player right over the contact. Follow the
      // outside of the player halo until there is space above the boss.
      const gap = pad + Math.max(35, shot.loupe ?? 0);
      const arc = Math.sqrt(Math.max(0, gap ** 2 - (y - shot.y) ** 2));
      const room = side < 0 ? shot.x : shot.w - shot.x;
      const clear =
        room < pad + arc
          ? shot.x - side * arc
          : shot.x + side * Math.max(arc, Math.abs(x - shot.x));
      const seat = bossSeat(shot, clear, y, size * 92);
      this.visible = seat.size >= 26;
      this.scale.set(seat.size / 92);
      this.position.set(seat.x, seat.y);
      return;
    }
    this.position.set(clamp(x, pad + inset, shot.w - pad - inset), y);
  }
}
