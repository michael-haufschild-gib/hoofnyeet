import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { Container, Sprite, Texture, TextureSource } from 'pixi.js';
import { StageScenery } from '../../lib/game/effects/scenery/stage';
import { createGame } from '../../lib/game/game-state';
import { withMediumPrecision } from './medium-precision';

/** One painted backdrop in the middle of a crash, with its shader inputs. */
export function theatre(t: TestContext) {
  const paper = new Sprite();
  const r = {
    w: 800,
    h: 430,
    zoom: 1,
    world: { x: -2180, y: 350 },
    budget: { density: 1 },
    background: new Container(),
    sideshow: new Container(),
    bgSprites: [paper] as const,
    reduced: false,
  };
  const art = new Texture({
    source: new TextureSource({ width: 1536, height: 1024 }),
  });
  const stage = withMediumPrecision(() => new StageScenery(r, art));
  t.after(() => {
    if (!stage.view.destroyed) stage.dispose();
    r.background.destroy({ children: true });
    art.destroy(true);
  });
  paper.position.set(-133, -300);
  paper.width = 1200;
  paper.height = 800;
  const s = createGame();
  s.phase = 'landing';
  s.impactX = 2500;
  s.impactSpeed = 1055;
  s.phaseTime = 0.28;
  s.sceneTime = 40.5;
  function vector(name: string): Float32Array {
    const group = stage.view.shader?.resources.paper;
    const value = group?.uniforms[name];
    if (!(value instanceof Float32Array))
      assert.fail('Missing uniform ' + name);
    return value;
  }
  return { r, s, paper, stage, art, vector };
}
