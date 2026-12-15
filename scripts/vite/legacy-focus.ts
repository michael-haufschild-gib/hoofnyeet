import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

// Keep the exception local to the reviewed Base UI implementation. Its focus
// history prunes disconnected nodes on reads and writes and retains at most 20.
const REF = 'new WeakRef(element)';
const COMPATIBLE_REF =
  'typeof WeakRef === "function" ? new WeakRef(element) : { deref: () => element }';

function focusModules() {
  const manifest = new URL(import.meta.resolve('@base-ui/react/package.json'));
  const info: unknown = JSON.parse(readFileSync(manifest, 'utf8'));
  if (
    !info ||
    typeof info !== 'object' ||
    !('name' in info) ||
    info.name !== '@base-ui/react' ||
    !('version' in info) ||
    info.version !== '1.7.0'
  )
    throw new Error(
      'Recheck the Base UI focus manager after upgrading @base-ui/react.',
    );
  const manager = new URL(
    'floating-ui-react/components/FloatingFocusManager',
    manifest,
  );
  const path = fileURLToPath(manager).replaceAll('\\', '/');
  return new Map([
    [
      path + '.mjs',
      '3f0edb189783d807799c0842253545f9813dd375d3d8e3658761ecabbcd5119d',
    ],
    [
      path + '.js',
      'd2dcf33998de5252454fc1bfd9e116f7d76a96477c69654eed3cb882d3fcf045',
    ],
  ]);
}

/**
 * The dev optimizer sees dependency sources before Vite's normal transforms.
 * Apply the same scoped patch in both pipelines, preserving native WeakRef
 * where available and leaving browser globals alone.
 */
export function legacyFocus() {
  const modules = focusModules();
  const patch = {
    name: 'hoof-legacy-dialog-focus',
    transform(source: string, id: string) {
      if (!id.includes('FloatingFocusManager.')) return;
      const file = id.replace(/\?.*$/, '').replaceAll('\\', '/');
      const expected = modules.get(file);
      if (!expected) return;
      if (createHash('sha256').update(source).digest('hex') !== expected)
        throw new Error(
          'Base UI focus manager changed. Recheck the bounded history.',
        );
      return { code: source.replace(REF, COMPATIBLE_REF), map: null };
    },
  };
  return {
    ...patch,
    enforce: 'pre',
    config: () => ({ optimizeDeps: { rolldownOptions: { plugins: [patch] } } }),
  } satisfies Plugin;
}
