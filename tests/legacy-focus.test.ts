import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { legacyFocus } from '../scripts/vite/legacy-focus';

const manager = new URL(
  'floating-ui-react/components/FloatingFocusManager.mjs',
  import.meta.resolve('@base-ui/react/package.json'),
);
const path = fileURLToPath(manager);
const source = readFileSync(path, 'utf8');

// Exercise Base UI's own history functions and imports in a fresh module.
// Only that module sees the older browser's missing constructor.
async function history(code: string, mode: 'legacy' | 'native') {
  const target = manager.href + '?focus-test=' + mode;
  const hook = registerHooks({
    load(url, context, next) {
      if (url !== target) return next(url, context);
      return {
        format: 'module',
        shortCircuit: true,
        source: [
          code,
          mode === 'legacy' ? 'const WeakRef = undefined;' : '',
          'export { addPreviouslyFocusedElement, getPreviouslyFocusedElement, previouslyFocusedElements };',
        ].join('\n'),
      };
    },
  });
  try {
    return await import(target);
  } finally {
    hook.deregister();
  }
}

void test('a browser without WeakRef can return dialog focus without retaining detached or expired buttons', async () => {
  const before = globalThis.WeakRef;
  const result = legacyFocus().transform(source, path + '?v=dev');
  if (!result) throw new Error('The focus manager was skipped');
  const stack = await history(result.code, 'legacy');
  const buttons = Array.from({ length: 22 }, () => ({ isConnected: true }));
  for (const button of buttons) stack.addPreviouslyFocusedElement(button);
  assert.equal(stack.getPreviouslyFocusedElement(), buttons[21]);
  assert.equal(stack.previouslyFocusedElements.length, 20);
  const last = buttons[21];
  if (last) last.isConnected = false;
  assert.equal(stack.getPreviouslyFocusedElement(), buttons[20]);
  for (const button of buttons.slice(2)) button.isConnected = false;
  assert.equal(stack.getPreviouslyFocusedElement(), undefined);
  assert.equal(stack.previouslyFocusedElements.length, 0);
  assert.equal(globalThis.WeakRef, before);
});

void test('Vite dependency optimization preserves native weak references for dialog focus', async () => {
  const [optimizer] =
    legacyFocus().config().optimizeDeps.rolldownOptions.plugins;
  const result = optimizer?.transform(source, path);
  if (!result) throw new Error('The optimizer skipped dialog focus');
  const stack = await history(result.code, 'native');
  const button = { isConnected: true };
  stack.addPreviouslyFocusedElement(button);
  assert.ok(stack.previouslyFocusedElements[0] instanceof WeakRef);
  assert.equal(stack.getPreviouslyFocusedElement(), button);
});

void test('the focus workaround rejects changed dependency code and ignores other modules', () => {
  const plugin = legacyFocus();
  assert.equal(
    plugin.transform(source, '/app/FloatingFocusManager.mjs'),
    undefined,
  );
  assert.throws(
    () =>
      plugin.transform(
        source.replace('LIST_LIMIT = 20', 'LIST_LIMIT = 200'),
        path,
      ),
    /Base UI focus manager/,
  );
});
