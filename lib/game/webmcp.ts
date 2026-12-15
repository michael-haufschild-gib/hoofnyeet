import type { GameController } from './controller';
interface ModelContext {
  registerTool(
    tool: {
      name: string;
      description: string;
      inputSchema: object;
      annotations: { readOnlyHint: boolean };
      execute: (input: unknown) => unknown;
    },
    options: { signal: AbortSignal },
  ): void | Promise<void>;
}
function start(game: GameController) {
  if (game.screen !== 'home')
    throw new Error('Return home to start a new attempt.');
  if (game.graphicsLost) throw new Error('Waiting for the picture to recover.');
  if (!game.ready) throw new Error('Artwork is still loading.');
  void game.start();
  return game.snapshot();
}

function press(game: GameController, input: unknown) {
  if (!input || typeof input !== 'object' || !('action' in input))
    throw new Error('action must be primary or secondary');
  const { action } = input;
  if (action !== 'primary' && action !== 'secondary')
    throw new Error('action must be primary or secondary');
  game.action(action);
  return game.snapshot();
}

/**
 * Publishes the read, start and action tools on the browser's model context so
 * an agent can drive the game, and returns a disposer that revokes them. A
 * browser without a model context registers nothing and yields a no-op
 * disposer; a rejected registration is swallowed rather than breaking the page.
 */
export function registerGameTools(game: GameController) {
  const context = (document as Document & { modelContext?: ModelContext })
    .modelContext;
  if (!context?.registerTool) return () => {};
  const lifecycle = new AbortController();
  const register = (
    name: string,
    description: string,
    execute: (input: unknown) => unknown,
    readOnlyHint: boolean,
    inputSchema: object = {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  ) => {
    try {
      void Promise.resolve(
        context.registerTool(
          {
            name,
            description,
            inputSchema,
            annotations: { readOnlyHint },
            execute,
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {}
  };
  register(
    'read_horse_game',
    'Read the current horse attempt, jump timing, distance and flight resources.',
    () => game.snapshot(),
    true,
  );
  register(
    'start_horse_attempt',
    'Play a random scene with random extras from the home screen. Existing Tour and Daily checkpoints are kept.',
    () => start(game),
    false,
  );
  register(
    'horse_action',
    'Press one game control. Primary runs, flaps or honks, then kicks, bounces or stomps. Secondary jumps or rolls, then uses the ability, calls a guest or answers the singer.',
    (input) => press(game, input),
    false,
    {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['primary', 'secondary'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  );
  return () => lifecycle.abort();
}
