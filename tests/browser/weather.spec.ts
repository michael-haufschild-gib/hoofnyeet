import { test, expect, openArena } from './fixtures';
import type { GameState } from '../../lib/game/game-state';
import type { WebGLRenderer, Container } from 'pixi.js';

test('personal weather runs in the same WebGL context and rewinds from the stolen moustache to the flash', async ({
  page,
}) => {
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (
      /shader error|invalid operation|gl_invalid|failed to compile/i.test(
        m.text(),
      )
    )
      warnings.push(m.text());
  });
  const errors = await openArena(page);
  const report = await page.evaluate(async () => {
    const c = window.__hoof,
      r = c.renderer;
    c.setExporting(true);
    const path = '/lib/game/simulation.ts';
    const { createGame, startGame, stepGame, jumpTarget, act } = await import(
      path
    );
    const s: GameState = createGame();
    startGame(s);
    s.reactive = true;
    await r.prepareLevel('farm', 'buttercup');
    const native = r.app.renderer as WebGLRenderer;
    const gl = native.gl;
    const layers = [
      'weather-inspector',
      'weather-on-fire',
      'weather-downpour',
      'weather-lightning',
      'radiograph',
      'liberated-whiskers',
      'liberated-bowler',
      'frog-commuter',
      'wet-herring',
      'weather-reflection',
    ];
    const nodes = layers.map((name) => {
      const p = r.scene.getChildByLabel(name, true);
      if (!p) throw new Error('Missing layer ' + name);
      return p;
    });
    function shown(n: Container): boolean {
      if (!n.visible || n.alpha < 0.001) return false;
      return !n.parent || shown(n.parent);
    }
    function paint(q: GameState) {
      r.reset();
      r.draw(q, 1, 300);
      return nodes.map(shown);
    }
    let tap = 0,
      flip = false;
    const sample = new Map<string, GameState>();
    function keep(name: string) {
      if (!sample.has(name))
        sample.set(name, {
          ...s,
          sceneTime: s.time,
          time: 77,
          events: [],
          rings: s.rings.slice(),
        });
    }
    for (let i = 0; i < 1800; i++) {
      if (s.phase === 'runup') {
        if (tap++ % 18 === 0) act(s, 'primary');
        if (s.x >= jumpTarget(s).center) act(s, 'secondary');
      }
      if (s.phase === 'flight' && !flip && s.phaseTime > 0.78) {
        flip = true;
        act(s, 'secondary');
      }
      stepGame(s);
      if (s.phase === 'runup' && s.phaseTime > 2.3) keep('fire');
      if (s.phase === 'flight') {
        if (s.phaseTime > 0.22) keep('bolt');
        if (s.phaseTime > 1.43) keep('reply');
        if (s.phaseTime > 2.08) keep('shower');
        if (s.phaseTime > 3.6) {
          keep('debonair');
          break;
        }
      }
    }
    function pose(id: string) {
      const f = sample.get(id);
      if (!f) throw new Error('Missing ' + id);
      return f;
    }
    const fire = paint(pose('fire'));
    const bolt = paint(pose('bolt'));
    const picture = r.canvas.toDataURL();
    // Use a live strike, with fully populated uniforms, to catch any stray
    // pixels from the tiny driver warmup draws on top of the game.
    r.weather?.restoreGraphics();
    r.weather?.prepare(native);
    const proof = r.weather?.firstPaint(r.scene);
    r.app.render();
    const invisible = !!proof && picture === r.canvas.toDataURL();
    proof?.destroy();
    const reply = paint(pose('reply'));
    const dressed = paint(pose('debonair'));
    const drenched = paint(pose('shower'));
    paint(pose('bolt'));
    const exact = picture === r.canvas.toDataURL();
    const skeleton = r.pony.visible;
    const dry = paint({ ...pose('bolt'), weather: undefined });
    r.gentle = true;
    r.reduced = true;
    const soft = paint(pose('bolt'));
    const whole = r.pony.visible;
    const frog = paint({
      ...pose('shower'),
      failed: true,
      phase: 'landing',
      weather: { since: 0, soaked: (pose('shower').sceneTime ?? 0) - 0.7 },
    });
    const fish = paint({
      ...pose('shower'),
      weather: { ...pose('shower').weather, since: 0, reversal: undefined },
    });
    return {
      fire,
      bolt,
      exact,
      invisible,
      reply,
      dressed,
      drenched,
      skeleton,
      dry,
      soft,
      whole,
      fish,
      frog,
      gl: gl.getError(),
      samplers: native.limits.maxBatchableTextures,
    };
  });
  const labels = (m: boolean[]) =>
    m.flatMap((on, i) =>
      on
        ? [
            [
              'cloud',
              'fire',
              'rain',
              'bolt',
              'xray',
              'moustache',
              'hat',
              'frog',
              'fish',
              'pool',
            ][i],
          ]
        : [],
    );
  expect(labels(report.fire)).toEqual(['cloud', 'fire', 'rain', 'pool']);
  expect(labels(report.bolt)).toEqual([
    'cloud',
    'fire',
    'rain',
    'bolt',
    'xray',
    'pool',
  ]);
  expect(labels(report.reply)).toEqual([
    'cloud',
    'fire',
    'rain',
    'bolt',
    'moustache',
    'hat',
    'pool',
  ]);
  expect(labels(report.dressed)).toContain('moustache');
  expect(labels(report.drenched)).toContain('rain');
  expect(labels(report.frog)).toContain('frog');
  expect(labels(report.fish)).toContain('fish');
  expect(report.skeleton).toBe(false);
  expect(labels(report.dry)).toEqual([]);
  expect(labels(report.soft)).toContain('xray');
  expect(report.whole).toBe(true);
  expect(report.exact).toBe(true);
  expect(report.invisible).toBe(true);
  expect(report.gl).toBe(0);
  expect(report.samplers).toBeGreaterThan(0);
  expect(report.samplers).toBeLessThanOrEqual(8);
  expect(errors).toEqual([]);
  expect(warnings).toEqual([]);
});
