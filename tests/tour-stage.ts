import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { Graphics, Sprite, Texture } from 'pixi.js';
import { artFoot, fitArt } from '../lib/game/art/geometry';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { KITS, type KitWorld } from '../lib/game/catalogue/kits';
import { bossPose } from '../lib/game/catalogue/machinery';
import { SpectatorShow } from '../lib/game/effects/shows/spectator-show';
import { EncoreShow } from '../lib/game/effects/shows/encore-show';
import { BossShow } from '../lib/game/effects/shows/boss-show';
import { CarnageBrush } from '../lib/game/effects/slapstick/carnage-brush';
import sprites from '../public/art/sprites.json';

export const venues = Object.keys(KITS) as KitWorld[];
const shared = [
  ...Object.keys(sprites),
  'heart',
  'brain',
  'tooth',
  'droplet',
  'skin',
  'bouquet',
  'sausage',
];
export const anatomy =
  /^(?:heart|brain|eye|bone|tooth|skeleton|sausage|droplet|skeletal.*)$/;
export const road = 3000;

export function theatre(t: TestContext, id: KitWorld) {
  const kit = KITS[id];
  const art = Object.fromEntries(
    [...shared, ...Object.values(kit)].map((key) => [
      key,
      new Texture({ source: Texture.WHITE.source, label: key }),
    ]),
  );
  const pool = new CarnageBrush(art);
  const cast = pool.art.bind(pool);
  const front = new Graphics(),
    back = new Graphics();
  const guest = new SpectatorShow(front, cast);
  const encore = new EncoreShow(back, cast);
  const boss = new BossShow(
    pool.drawings,
    cast,
    pool.mouth.bind(pool),
    pool.organ.bind(pool),
    pool.ribbon.bind(pool),
  );
  const ink = [front, back, encore.behind, pool.tissue, pool.drawings];
  const strokes = () =>
    ink.reduce(
      (n, g) =>
        n + (g instanceof Graphics ? g.context.instructions.length : g.strokes),
      0,
    );
  const shape = { part: kit.boss, ...fitArt(kit.boss, 190, 180) };
  const origin = bossPose(id, 2, shape);
  const arrival: CarnageCue = {
    id: 'troupe',
    kind: 'landing',
    stage: 0,
    at: 8,
    x: road,
    y: 0,
    power: 1,
    seed: 31,
    world: id,
    encore: 1,
  };
  const defeat: CarnageCue = {
    id: 'revolt',
    kind: 'boss',
    at: 2,
    x: road + origin.x,
    y: origin.y,
    power: 2,
    seed: 31,
    world: id,
    bodyId: 2,
  };
  const options = {
    gentle: false,
    reduced: false,
    density: 1,
    left: road - 850,
    right: road + 850,
  };
  function draw(
    show: 'guest' | 'encore' | 'boss' | 'all',
    age: number,
    angle = 0,
    shift = 0,
  ) {
    const { gentle, reduced, density, left, right } = options;
    pool.left = left;
    pool.right = right;
    pool.gentle = gentle;
    pool.reduced = reduced;
    pool.rewind();
    for (const g of ink) g.clear();
    if (show === 'guest' || show === 'all')
      guest.draw(arrival, arrival.at + age, gentle, reduced, options);
    if (show === 'encore' || show === 'all')
      encore.draw(
        arrival,
        arrival.at + age,
        gentle,
        reduced,
        density,
        left,
        right,
      );
    const point = bossPose(id, defeat.at + age, shape);
    const body = {
      ...shape,
      x: road + point.x + shift,
      y: point.y,
      id: 2,
      angle,
      tint: 0xffffff,
      alpha: 1,
      boss: true,
    };
    if (show === 'boss' || show === 'all')
      boss.draw(defeat, defeat.at + age, body, gentle, reduced);
    pool.hideUnused();
    return body;
  }
  const actors = () => pool.pool.filter((s) => s.visible);
  const actor = (key: string) => {
    const found = actors().find((p) => p.texture.label === key);
    if (!found)
      assert.fail(
        id +
          ' missing ' +
          key +
          ' in ' +
          actors()
            .map((n) => n.label)
            .join(', '),
      );
    return found;
  };
  const picture = () =>
    actors().map((p) => [
      p.texture.label,
      p.x,
      p.y,
      p.rotation,
      p.scale.x,
      p.scale.y,
      p.alpha,
      p.tint,
    ]);
  t.after(() => {
    pool.dispose();
    pool.actors.destroy({ children: true });
    for (const g of ink) g.destroy({ context: true });
    for (const image of Object.values(art)) image.destroy(false);
  });
  return {
    draw,
    actor,
    actors,
    picture,
    pool,
    front,
    back,
    ink,
    strokes,
    options,
    kit,
    arrival,
    defeat,
  };
}

export function sole(s: Sprite) {
  return (
    s.y +
    artFoot(
      s.texture.label ?? '',
      s.width,
      s.height,
      s.rotation * Math.sign(s.scale.x),
    )
  );
}
