import { Container, Sprite, type Texture } from 'pixi.js';
import { SEAT_SPACING, spectatorCells } from '../art/terrain';
import { KITS, kitFor, TRACKSIDE_FANS } from '../catalogue/kits';
import { noise } from '../catalogue/escalation';
import { SHOULDER } from '../art/running-lane';
import { GROUND_Y } from '../art/geometry';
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

function retire(sprites: Sprite[], from: number) {
  for (let i = from; i < sprites.length; i++) {
    const extra = sprites[i];
    if (extra) extra.visible = false;
  }
}

function supporter(s: GameState, cell: number) {
  const [local, first, second] = supporters[s.world];
  if (cell % 3 === 1 || cell % 3 === -2) return local;
  return noise(s.seed, cell) > 0.5 ? first : second;
}

function cheer(
  fan: Sprite,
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
  fan.setSize(width, height + Math.abs(sway) * 2);
  fan.rotation = sway * 0.05 + hop * 0.006;
  fan.position.set(cell * SEAT_SPACING, -15 - hop - hover);
  return part === home && hop > 0 ? t : 0;
}

/**
 * The crowd sits one row back. Scale around the camera so a fan meets its
 * landmark on the same frame going either way. Seats never vanish behind
 * the pony and a successful catch sends a wave through the whole section.
 */
export class Grandstand extends Container {
  readonly seats: Sprite[] = [];
  readonly rails: Sprite[] = [];
  private readonly souvenirs: Sprite[] = [];

  constructor() {
    super({ label: 'trackside-audience', eventMode: 'none' });
    this.scale.set(depth);
    this.y = GROUND_Y - SHOULDER;
  }

  draw(view: View, s: GameState, time: number) {
    this.visible = s.phase !== 'title';
    if (!this.visible) return;
    this.x = view.cameraX * (1 - depth);
    const half = (view.w / 2 + 32) / (view.zoom * depth);
    const left = view.cameraX - half;
    const right = view.cameraX + half;
    const cells = spectatorCells(left, right);
    const quiet = view.reduced || view.budget.density < 0.55;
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
    const prize =
      kit && view.budget.density === 1 ? view.textures[kit.bonus] : undefined;
    let count = 0;
    for (let i = 0; i < cells.length; i++) {
      const seat = this.seats[i];
      const cell = cells[i];
      if (!seat || cell === undefined) continue;
      seat.visible = true;
      const t = cheer(seat, view, s, cell, time, age, kit?.guest);
      if (prize && t > 0) this.toss(prize, seat, count++, t, cell);
    }
    retire(this.seats, cells.length);
    retire(this.souvenirs, count);
  }

  private reserve(count: number) {
    while (this.seats.length < count) {
      const fan = new Sprite({ anchor: { x: 0.5, y: 1 } });
      this.addChildAt(fan, this.seats.length);
      this.seats.push(fan);
    }
  }

  // Local fans throw the same illustrated keepsake out of each hand, then
  // catch it as their feet touch down. A rewind unwinds the whole toss.
  private toss(
    prize: Texture,
    seat: Sprite,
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
