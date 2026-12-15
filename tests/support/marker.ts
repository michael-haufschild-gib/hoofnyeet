import assert from 'node:assert/strict';
import { Container, Texture } from 'pixi.js';
import type { BodyPose, CrashFrame } from '../../lib/game/catalogue/wreck';
import { GameRenderer } from '../../lib/game/renderer';
import { createGame } from '../../lib/game/game-state';
import {
  buildActors,
  buildSceneGraph,
} from '../../lib/game/renderer/scene-build';
import {
  paintBodies,
  paintCrashHat,
  paintMarker,
} from '../../lib/game/renderer/wreck-layer';

export function body(id: number, part: string, x = 100, y = -50): BodyPose {
  return {
    id,
    part,
    x,
    y,
    angle: 0,
    w: 96,
    h: 70,
    tint: 0xffffff,
    alpha: 1,
    boss: false,
  };
}

export function pile(): CrashFrame {
  return {
    bodies: [
      body(7, 'cube'),
      body(0, 'skeletal-torso'),
      body(12, 'offended-head'),
      body(91, 'baler'),
    ],
    focusId: 0,
    headId: 12,
    focusX: 100,
    focusY: -50,
    time: 5,
    kicks: 3,
    abilityReady: true,
    abilityAge: 0,
    havoc: 100,
    bossHits: 0,
    caption: '',
    flash: 0,
    synergy: '',
  };
}

export function stage() {
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  const hat = new Container({ label: 'headwear' });
  Object.assign(r, {
    perkEffects: { attached: new Container(), front: new Container() },
    crashHeadwear: {
      view: hat,
      fit() {
        hat.visible = true;
      },
    },
    ponyTexture: () => Texture.WHITE,
  });
  buildSceneGraph(r);
  buildActors(r);
  r.actors.addChild(hat);
  const s = createGame();
  s.phase = 'landing';
  const w = pile();
  s.wreck = w;
  r.world.position.set(300, 350);
  function paint(active = true) {
    paintMarker(r, s, active);
    paintBodies(r, s, active);
    paintCrashHat(r, s, w.time, active);
    r.actors.sortChildren();
  }
  function sprite(id: number) {
    const p = r.bodySprites.get(id);
    if (!p) assert.fail('No sprite for ' + id);
    return p;
  }
  return { r, s, w, hat, paint, sprite };
}
