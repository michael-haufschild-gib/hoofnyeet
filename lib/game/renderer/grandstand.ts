import { Audience } from '../art/spine/audience';
import { Container, Sprite, type Texture } from 'pixi.js';
import { spectatorCells } from '../art/terrain';
import { SEAT_SPACING, survives } from '../mayhem/toll';
import { KITS, kitFor, TRACKSIDE_FANS } from '../catalogue/kits';
import { noise } from '../catalogue/escalation';
import { SHOULDER } from '../art/running-lane';
import { GROUND_Y } from '../art/geometry';
import { HatRack } from '../festive/hats';
import type { WorldId } from '../content';
import type { GameState } from '../game-state';

const supporters: Record<WorldId, readonly [string, string, string]> = {
  farm: ['cowFan', 'goose', 'sheep'],
  candy: ['gummyFan', 'donut', 'cowFan'],
  carnival: ['sealFan', 'goose', 'gummyFan'],
  office: ['clerkFan', 'officeGoose', 'goose'],
  moon: ['mouseFan', 'ufo', 'cowFan'],
  afterlife: ['guardFan', 'ghost', 'skeleton'],
  reef: [KITS.reef.guest, 'sealFan', 'guardFan'],
  feast: [KITS.feast.guest, 'gummyFan', 'donut'],
  jurassic: [KITS.jurassic.guest, 'cowFan', 'sheep'],
  opera: [KITS.opera.guest, 'clerkFan', 'goose'],
  gut: [KITS.gut.guest, 'gummyFan', 'ghost'],
  clock: [KITS.clock.guest, 'mouseFan', 'officeGoose'],
  glue: [KITS.glue.guest, 'cowFan', 'sealFan'],
  chapel: [KITS.chapel.guest, 'ghost', 'skeleton'],
  vault: [KITS.vault.guest, 'clerkFan', 'officeGoose'],
  radio: [KITS.radio.guest, 'sealFan', 'gummyFan'],
  hatchery: [KITS.hatchery.guest, 'sheep', 'mouseFan'],
  uranus: [KITS.uranus.guest, 'ufo', 'ghost'],
  morgue: [KITS.morgue.guest, 'guardFan', 'ghost'],
  flume: [KITS.flume.guest, 'sealFan', 'swimring'],
  aviary: [KITS.aviary.guest, 'goose', 'ghost'],
  crypt: [KITS.crypt.guest, 'skeleton', 'ghost'],
  noon: [KITS.noon.guest, 'sheep', 'cowFan'],
  nebula: [KITS.nebula.guest, 'ufo', 'mouseFan'],
};

/** Both seeded alternatives must be ready before the first camera move.
 * Other spectators already travel with the props or the local guest kit. */
export function fanSheets(id: WorldId) {
  return TRACKSIDE_FANS.filter((name) =>
    supporters[id].includes(name + 'Fan'),
  ).map((name) => `fan-${name}` as const);
}

const depth = 0.78;
const span = 1024;

interface View {
  w: number;
  zoom: number;
  cameraX: number;
  textures: Readonly<Record<string, Texture>>;
  reduced: boolean;
  budget: { density: number };
}

function cheerAge(s: GameState) {
  if (s.wreck) {
    const { time, show } = s.wreck;
    const tap = show?.lastTap;
    const hit = tap && tap.grade !== 'early' ? tap.at : 0;
    return (
      time -
      Math.max(hit, show?.lastCall?.at ?? 0, show?.stomp?.strike?.at ?? 0)
    );
  }
  const catchAt = s.crew?.last;
  return catchAt?.points ? s.phaseTime - catchAt.at : Infinity;
}

function retire(sprites: Container[], from: number) {
  for (let i = from; i < sprites.length; i++) {
    const extra = sprites[i];
    if (extra) extra.visible = false;
  }
}

/** The drawing in one seat, alive or otherwise. */
export function supporter(s: Pick<GameState, 'world' | 'seed'>, cell: number) {
  const [local, first, second] = supporters[s.world];
  if (cell % 3 === 1 || cell % 3 === -2) return local;
  return noise(s.seed, cell) > 0.5 ? first : second;
}

// Only the full show has hands free for a souvenir.
function keepsake(view: View, kit: ReturnType<typeof kitFor>) {
  return kit && view.budget.density === 1
    ? view.textures[kit.bonus]
    : undefined;
}

/** The front row starts to understand a second before it matters. */
function dread(s: GameState, cell: number) {
  if (!s.wreck || s.wreck.show?.stomp?.strike) return 0;
  const gap = cell * SEAT_SPACING - s.wreck.focusX;
  if (gap < 0 || gap > 1300) return 0;
  return Math.min(1, (1300 - gap) / 500);
}

function cheer(
  fan: Audience,
  view: View,
  s: GameState,
  cell: number,
  clock: number,
  age: number,
  home: string | undefined,
) {
  const part = supporter(s, cell);
  const picture = view.textures[part];
  if (!picture) {
    fan.visible = false;
    return 0;
  }
  fan.texture = picture;
  const height = (part === home ? 70 : 54) + noise(s.seed + 23, cell) * 14;
  const width = (height * picture.width) / picture.height;
  const sway = clock ? Math.sin(clock * 3.2 + cell * 2.1) : 0;
  const t = (age - (((cell % 6) + 6) % 6) * 0.05) / 0.58;
  const hop = t > 0 && t < 1 ? Math.sin(Math.PI * t) * 19 : 0;
  const hover = part === 'ghost' || part === 'ufo' ? 10 + sway * 4 : 0;
  const fear = clock ? dread(s, cell) : 0;
  const shiver = fear * Math.sin(clock * 71 + cell * 1.7);
  fan.scale.set(
    width * (1 - fear * 0.12),
    (height + Math.abs(sway) * 2) * (1 + fear * 0.34),
  );
  fan.cheer(clock + cell * 0.37, t * 0.58, !clock);
  fan.rotation = sway * 0.05 + hop * 0.006 + fear * 0.16 + shiver * 0.05;
  fan.position.set(cell * SEAT_SPACING + shiver * 4, -15 - hop - hover);
  return part === home && hop > 0 ? t : 0;
}

/**
 * Seat spacing and fence posts share the same world units as the course signs.
 * Only older recordings shrink and pan the whole stand with the camera.
 */
export class Grandstand extends Container {
  readonly seats: Audience[] = [];
  readonly rails: Sprite[] = [];
  private readonly souvenirs: Sprite[] = [];
  private readonly hats = new HatRack();

  constructor() {
    super({ label: 'trackside-audience', eventMode: 'none' });
    this.addChild(this.hats);
    this.y = GROUND_Y - SHOULDER;
  }

  draw(view: View, s: GameState, time: number) {
    this.visible = s.phase !== 'title';
    if (!this.visible) return;
    const anchored = (s.contentVersion ?? 0) >= 11;
    this.scale.set(anchored ? 1 : depth);
    this.x = anchored ? 0 : view.cameraX * (1 - depth);
    const centre = view.cameraX;
    const half = (view.w / 2 + 32) / (view.zoom * this.scale.x);
    const left = centre - half;
    const right = centre + half;
    const cells = spectatorCells(left, right);
    const quiet =
      view.reduced ||
      view.budget.density < 0.55 ||
      (s.contentVersion ?? 0) < 10;
    const age = quiet ? Infinity : cheerAge(s);
    this.fill(view, s, cells, quiet ? 0 : time, age);
    this.fence(view.textures[s.world + 'Rail'], left, right);
  }

  private fill(
    view: View,
    s: GameState,
    cells: number[],
    time: number,
    age: number,
  ) {
    this.reserve(cells.length);
    const kit = kitFor(s.world);
    const prize = keepsake(view, kit);
    let count = 0;
    const now = s.sceneTime ?? s.time;
    this.hats.begin();
    for (const [i, cell] of cells.entries()) {
      const seat = this.seats[i];
      if (!seat) continue;
      seat.visible = survives(s.toll, cell, now);
      if (!seat.visible) continue;
      const t = cheer(seat, view, s, cell, time, age, kit?.guest);
      this.hats.fit(seat, supporter(s, cell), view.textures);
      if (prize && t > 0) this.toss(prize, seat, count++, t, cell);
    }
    this.hats.end();
    retire(this.seats, cells.length);
    retire(this.souvenirs, count);
  }

  private reserve(count: number) {
    while (this.seats.length < count) {
      const fan = new Audience('crowd');
      fan.pivot.y = 0.5;
      this.addChildAt(fan, this.seats.length);
      this.seats.push(fan);
    }
  }

  // Local fans throw the same illustrated keepsake out of each hand, then
  // catch it as their feet touch down. A rewind unwinds the whole toss.
  private toss(
    prize: Texture,
    seat: Audience,
    index: number,
    t: number,
    cell: number,
  ) {
    let sprite = this.souvenirs[index];
    if (!sprite) {
      sprite = new Sprite({ label: 'souvenir', anchor: 0.5 });
      this.addChildAt(sprite, this.seats.length + index);
      this.souvenirs.push(sprite);
    }
    const side = cell % 2 ? 1 : -1;
    sprite.texture = prize;
    sprite.visible = true;
    const rise = 4 * t * (1 - t);
    sprite.position.set(
      seat.x + side * (1 - 2 * t) * 39,
      seat.y - 0.5 * seat.height - rise * 61,
    );
    sprite.setSize(29 + rise * 7);
    sprite.rotation = side * (t - 0.5) * 5;
    sprite.alpha = Math.min(1, rise * 4);
  }

  private fence(picture: Texture | undefined, left: number, right: number) {
    const start = Math.floor(left / span);
    const count =
      picture && right - left < span * 96 ? Math.ceil(right / span) - start : 0;
    while (this.rails.length < count) {
      const rail = new Sprite();
      this.addChild(rail);
      this.rails.push(rail);
    }
    for (let i = 0; i < this.rails.length; i++) {
      const rail = this.rails[i];
      if (!rail) continue;
      rail.visible = i < count;
      if (!rail.visible || !picture) continue;
      rail.texture = picture;
      rail.setSize(span, 64);
      rail.position.set((start + i) * span, -59);
    }
  }
}
