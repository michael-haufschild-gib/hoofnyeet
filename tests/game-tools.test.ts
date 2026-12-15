import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { registerGameTools } from '../lib/game/webmcp';
import { menu } from './support/menu';

type BrowserControl = {
  name: string;
  description: string;
  annotations: { readOnlyHint: boolean };
  execute(input?: unknown): unknown;
};

function fixture(t: TestContext) {
  const { game } = menu();
  t.after(() => game.dispose());
  const tools = new Map<string, BrowserControl>();
  Object.assign(document, {
    modelContext: {
      registerTool(tool: BrowserControl, { signal }: { signal: AbortSignal }) {
        tools.set(tool.name, tool);
        signal.addEventListener('abort', () => tools.delete(tool.name));
      },
    },
  });
  const dispose = registerGameTools(game);
  t.after(dispose);
  const get = (name: string) => {
    const tool = tools.get(name);
    if (!tool) assert.fail('Missing browser control ' + name);
    return tool;
  };
  return { game, dispose, tools, get };
}

void test('browser controls advertise the landing and cannot be called with coerced arrays', (t) => {
  const { game, get, dispose, tools } = fixture(t);
  const read = get('read_horse_game');
  assert.equal(read.annotations.readOnlyHint, true);
  assert.deepEqual(read.execute(), game.snapshot());
  const action = get('horse_action');
  assert.equal(action.annotations.readOnlyHint, false);
  assert.match(action.description, /kick/i);
  assert.match(action.description, /call/i);
  const presses: string[] = [];
  t.mock.method(game, 'action', (kind: string) => presses.push(kind));
  for (const invalid of [1, null, undefined, ['primary'], {}, 'left']) {
    assert.throws(
      () => action.execute({ action: invalid }),
      /primary or secondary/,
    );
  }
  action.execute({ action: 'secondary' });
  action.execute({ action: 'primary' });
  assert.deepEqual(presses, ['secondary', 'primary']);
  dispose();
  assert.equal(tools.size, 0);
});

void test('an external start cannot discard a linked route, a pit reward or a live performance', (t) => {
  const { game, get } = fixture(t);
  const start = get('start_horse_attempt');
  const launches: string[] = [];
  t.mock.method(game, 'start', () => launches.push('quick'));
  start.execute();
  assert.deepEqual(launches, ['quick']);
  game.startRun('tour');
  if (!game.run) assert.fail('No tour');
  game.run.target = 0;
  const route = game.run;
  for (const screen of ['briefing', 'pitstop', 'game', 'results'] as const) {
    game.screen = screen;
    assert.throws(() => start.execute(), /home/i);
    assert.equal(game.run, route);
  }
  assert.equal(launches.length, 1);
  game.screen = 'home';
  game.graphicsLost = true;
  assert.throws(() => start.execute(), /picture/i);
  assert.equal(launches.length, 1);
});
