import type { TestContext } from 'node:test';
import {
  Application,
  CanvasTextMetrics,
  Container,
  DOMAdapter,
  Sprite,
  Text,
  Texture,
  TextureSource,
  type TextStyle,
} from 'pixi.js';
import { ImpactEffects } from '../../lib/game/effects/impact-effects';
import { createGame, type GameEvent } from '../../lib/game/simulation';

export function visibleWords(root: Container, out: Text[] = []) {
  for (const child of root.children) {
    if (!child.visible) continue;
    if (child instanceof Text) out.push(child);
    else visibleWords(child, out);
  }
  return out;
}

export function impactStage(t: TestContext) {
  // Only the font and GPU are simulated. Measure final rotated Pixi bounds
  // after projecting the actual world and the impact's own transform.
  t.mock.method(DOMAdapter.get(), 'createCanvas', () => ({
    width: 1,
    height: 1,
    getContext: () => null,
    dispatchEvent: () => true,
  }));
  t.mock.method(
    CanvasTextMetrics,
    'measureText',
    (text: string, style: TextStyle) => ({
      width: text.length * style.fontSize * 0.62 + 9,
      height: style.fontSize * 1.2 + 9,
    }),
  );
  const app = new Application();
  const generateTexture = () =>
    new Texture({ source: new TextureSource({ width: 16, height: 16 }) });
  Object.assign(app, { renderer: { generateTexture } });
  const fx = new ImpactEffects(app, {});
  const world = app.stage;
  world.addChild(fx.backdrop, fx.container);
  const shot = {
    world,
    w: 390,
    h: 728,
    hudInset: 136,
    captionInset: 34,
    framing: { safeTop: 144, subjectZoom: 1 },
    playerMarker: new Container({ visible: false }),
    pony: new Container(),
  };
  const game = createGame();
  game.phase = 'flight';
  shot.pony.position.set(158, 530);
  function hit(
    kind: GameEvent['kind'],
    at: number,
    sound?: string,
    x = 55,
    y = 615,
  ) {
    fx.event({ kind, sound, sceneTime: at, x, y }, false, false);
  }
  const words = () => visibleWords(fx.container);
  function draw(time: number, reduced = false) {
    fx.update(time, game, reduced, world, false, shot);
    return words();
  }
  function rays() {
    return fx.backdrop.children.filter((n) => n instanceof Sprite && n.visible)
      .length;
  }
  t.after(() => {
    fx.dispose();
    world.destroy({ children: true });
  });
  return { world, fx, game, shot, hit, words, draw, rays };
}
