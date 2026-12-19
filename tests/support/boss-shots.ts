import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import type { CarnageCue } from '../../lib/game/catalogue/escalation';
import type { CrashFrame } from '../../lib/game/catalogue/wreck';
import { worldById, type WorldId } from '../../lib/game/content';
import { bossPart } from '../../lib/game/crash/rig';
import { KITS } from '../../lib/game/catalogue/kits';
import { guestSheets } from '../../lib/game/renderer/atlas';
import { BossCam } from '../../lib/game/crew/boss/cam';
import sheet from '../../public/art/sprites.json';
import type { ArcadeShot } from '../../lib/game/crew/sightlines';

export function loss(world: WorldId, distant = true) {
  const body = {
    id: 7,
    part: bossPart(world),
    boss: true,
    w: 184,
    h: 168,
    angle: 0.07,
    tint: 0xffffff,
    alpha: 1,
    x: distant ? 2900 : 1068,
    y: -103,
  };
  const cue: CarnageCue = {
    id: 'quota',
    kind: 'boss',
    at: 1.5,
    x: body.x,
    y: body.y,
    world,
    bodyId: 7,
    seed: 32,
    power: 2,
    cutaway: true,
  };
  const hits = 3 + 2 * worldById(world).act;
  const wreck: CrashFrame = {
    bodies: [body],
    bossHits: hits,
    bossHit: { id: 7, at: 1.5, hits },
    havoc: 0,
    focusX: 1000,
    focusY: -52,
    synergy: '',
    kicks: 1,
    time: 2.05,
    abilityReady: false,
    abilityAge: 5,
    caption: '',
    flash: 0,
    carnage: { cues: [cue], attachments: [] },
  };
  return { body, cue, wreck, hits };
}

export const phone = {
  w: 360,
  h: 640,
  top: 198,
  bottom: 586,
  x: 160,
  y: 469,
  zoom: 0.68,
  buttons: { top: 111, bottom: 191, inset: 95 },
};
export const short = {
  w: 568,
  h: 320,
  top: 82,
  bottom: 279,
  x: 241,
  y: 214,
  zoom: 0.63,
  buttons: { top: 126, bottom: 199, inset: 85 },
};

export const seats = [
  { ...phone, top: 102, wager: { left: 7, right: 353, top: 105, bottom: 178 } },
  { ...short, wager: { left: 6, right: 562, top: 120, bottom: 204 } },
  {
    ...short,
    h: 255,
    top: 80,
    bottom: 226,
    wager: { left: 12, right: 556, top: 113, bottom: 196 },
  },
  {
    ...phone,
    w: 1220,
    h: 744,
    x: 510,
    y: 313,
    top: 85,
    bottom: 685,
    wager: { left: 138, right: 773, top: 187, bottom: 409 },
  },
  {
    ...phone,
    w: 960,
    h: 420,
    x: 498,
    y: 215,
    top: 74,
    bottom: 352,
    wager: { left: 405, right: 912, top: 127, bottom: 304 },
  },
];

export function checkMargins(node: Container | undefined, shot: ArcadeShot) {
  if (!node || !shot.wager) assert.fail('Missing witness or gauge');
  const { left, right, top, bottom } = shot.wager;
  const b = node.getBounds();
  if (shot.h === 255 && b.maxY < top) assert.ok(b.maxX < right - 43);
  assert.ok(
    b.minX >= 0 &&
      b.maxX <= shot.w &&
      b.minY >= shot.top &&
      b.maxY <= shot.bottom,
    node.label + ' fell outside stage on ' + shot.w,
  );
  assert.ok(
    b.minX > right || b.maxX < left || b.minY > bottom || b.maxY < top,
    node.label + ' obscures timing on ' + shot.w,
  );
}

export function rig(t: TestContext, booked: boolean | 'knockout' = false) {
  const keys = new Set([
    ...Object.entries(guestSheets).flatMap(([key, art]) =>
      booked && key.startsWith('grudge-') ? Object.keys(art) : [],
    ),
    ...Object.keys(sheet),
    ...(booked === 'knockout'
      ? Object.keys(guestSheets['kit-last-rites'])
      : []),
    ...Object.values(KITS).flatMap((k) => Object.values(k)),
    'brain',
    'ghost-head',
    'copier',
    'swimring',
    'offended-head',
    'officeGoose',
  ]);
  const bank = Object.fromEntries(
    [...keys].map((k) => [
      k,
      new Texture({ source: Texture.WHITE.source, label: k }),
    ]),
  );
  const cam = new BossCam(bank);
  t.after(() => {
    cam.view.destroy({ children: true });
    cam.sendoff.destroy({ children: true });
    cam.stamp.destroy({ context: true });
    for (const tex of Object.values(bank)) tex.destroy(false);
  });
  return cam;
}

export function sprites(layer: Container): Sprite[] {
  return layer.children.flatMap((child) =>
    child instanceof Sprite ? [child] : sprites(child),
  );
}
