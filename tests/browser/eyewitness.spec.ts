import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { GameState } from '../../lib/game/game-state';

test('the third crossing projects a live reflection, a tear or an elastic trophy on the same stage', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    await r.prepareLevel('farm', 'buttercup');
    const path = '/lib/game/simulation.ts';
    const {
      createGame,
      startGame,
      act,
      stepGame,
      jumpTarget,
    }: typeof import('../../lib/game/simulation') = await import(path);
    function still(at: number, roll = true) {
      const s = createGame();
      startGame(s);
      s.reactive = true;
      let step = 0,
        flap = 0;
      let turn = roll;
      for (let n = 0; n < 2200; n++) {
        if (s.phase === 'runup') {
          if (step++ % 18 === 0) act(s, 'primary');
          if (s.x >= jumpTarget(s).center) act(s, 'secondary');
        }
        if (s.phase === 'flight') {
          if (flap < 3 && s.phaseTime >= 0.5 + flap * 0.84) {
            act(s, 'primary');
            flap++;
          }
          if (turn && s.phaseTime >= 3.92) {
            act(s, 'secondary');
            turn = false;
          }
          if (s.phaseTime >= at) return s;
        }
        stepGame(s);
      }
      throw Error('Missed mark at ' + at);
    }
    const actEye = r.cast.witness;
    const mirror = actEye?.sky.getChildByLabel('cornea', true);
    const duck = actEye?.sky.getChildByLabel('first-class-tear', true);
    if (!actEye || !mirror || !duck) throw Error('No witness on stage');
    function print(s: GameState) {
      r.reset();
      r.draw(s, 0, s.time);
      return r.canvas.toDataURL();
    }
    const onMark = still(3.92);
    const frame = print(onMark);
    const optics = actEye.iris.shader?.resources.optics.uniforms;
    const cue = optics.uAct[2] > 0;
    const blink = optics.uLens[3];
    const turned = mirror.scale.x < 0;
    const reflected =
      mirror.visible && mirror.children.filter((p) => p.visible).length;
    const alternate = () => {
      r.app.render();
      return r.canvas.toDataURL();
    };
    actEye.iris.visible = false;
    const ink = alternate() !== frame;
    actEye.iris.visible = true;
    const restored = alternate() === frame;
    mirror.visible = false;
    const seen = alternate() !== frame;
    print(still(4.82, false));
    const wept = duck.visible && actEye.sky.visible && !actEye.leash.visible;
    const success = still(4.8);
    const proof = print(success);
    const won =
      actEye.leash.visible &&
      actEye.globe.visible &&
      actEye.globe.texture === r.textures['eyeball-right'] &&
      !duck.visible;
    print(still(5.46));
    const carried = !actEye.sky.visible && actEye.leash.visible;
    r.gentle = true;
    const replaced =
      print(success) !== proof && actEye.globe.texture === r.textures.beachBall;
    r.gentle = false;
    r.reduced = true;
    print(success);
    const quiet = !actEye.sky.getChildByLabel('the-waterworks', true)?.visible;
    r.reduced = false;
    const old = still(3.92);
    delete old.crew?.witness;
    print(old);
    const hidden = !actEye.sky.visible && !actEye.leash.visible;
    const exact = print(onMark) === frame;
    return {
      ink,
      cue,
      blink,
      turned,
      reflected,
      seen,
      restored,
      wept,
      won,
      carried,
      replaced,
      quiet,
      hidden,
      exact,
    };
  });
  expect(report).toEqual({
    ink: true,
    cue: true,
    blink: 0,
    turned: true,
    reflected: 7,
    seen: true,
    restored: true,
    wept: true,
    won: true,
    carried: true,
    replaced: true,
    quiet: true,
    hidden: true,
    exact: true,
  });
  expect(errors).toEqual([]);
});
