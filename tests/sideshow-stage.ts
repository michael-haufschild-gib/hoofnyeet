import assert from 'node:assert/strict';
import { Container, Graphics, Texture } from 'pixi.js';
import { GATE, boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { KITS } from '../lib/game/catalogue/kits';
import { type WorldId, WORLDS } from '../lib/game/content';
import { createGame } from '../lib/game/game-state';
import { WorldSideshow } from '../lib/game/renderer/sideshow/stage';

const local = Object.values(KITS).flatMap((kit) =>
  Object.values(kit).map((part) => [part, Texture.WHITE] as const),
);

export const art = {
  ...Object.fromEntries(local),
  panicEgg: Texture.WHITE,
  frosty: Texture.WHITE,
  goose: Texture.WHITE,
  officeGoose: Texture.WHITE,
  wedge: Texture.WHITE,
  ufo: Texture.WHITE,
  soap: Texture.WHITE,
  skeleton: Texture.WHITE,
  ghost: Texture.WHITE,
  stamp: Texture.WHITE,
};

export function stageNodes(root: Container): Container[] {
  return [root, ...root.children.flatMap(stageNodes)];
}

export function loadSideshowTour(show: WorldSideshow) {
  return WORLDS.flatMap(({ id }) => {
    show.prepare(id, art);
    assert.ok(
      show.children.length <= 2,
      'Only the live and next world belong onstage',
    );
    const rig = show.getChildByLabel(id);
    if (!rig) assert.fail(id);
    return stageNodes(rig);
  });
}

export function theatre(world: WorldId) {
  const show = new WorldSideshow();
  const game = createGame();
  game.phase = 'flight';
  game.world = world;
  game.crew = boardingOrder(world, game.seed);
  const r = {
    w: 1280,
    reduced: false,
    gentle: false,
    budget: { density: 1 },
    framing: { x: 2050, ground: 536, safeTop: 112, zoom: 1.1 },
    world: new Container(),
    pony: new Container({ x: 412, y: 230 }),
    ringSprites: [new Graphics({ visible: false })],
    cast: {
      parade: {
        front: new Container(),
        bubble: new Container({ visible: false }),
        cue: new Container({ visible: false }),
      },
    },
    backgrounds: new Map([[world, Texture.WHITE]]),
  };
  show.prepare(world, art);
  function draw(at: number) {
    game.phaseTime = at;
    show.draw(r, game, at + 8);
  }
  function play(outcome: 'miss' | 'catch' | 'duet' | 'stampede', age = 0.63) {
    let crew = boardingOrder(world, game.seed);
    const guests = outcome === 'stampede' ? 3 : 1;
    let time = GATE.first;
    for (let i = 0; i < guests; i++) {
      time = GATE.first + i * GATE.gap;
      if (outcome === 'duet') crew = { ...crew, honkAt: time - 0.08 };
      if (outcome === 'miss') time += GATE.grace + 0.01;
      crew = passGate(crew, time, outcome !== 'miss', 0.5);
    }
    game.crew = crew;
    draw(time + age);
  }
  function part(label: string) {
    const node = show.getChildByLabel(label, true);
    if (!node) assert.fail(world + ' missing ' + label);
    return node;
  }
  return { show, r, game, draw, play, part };
}
