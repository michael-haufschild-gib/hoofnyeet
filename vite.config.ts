import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { versionCourseMedia } from './scripts/vite/course-media';
import { rapierWasm } from './scripts/vite/rapier-wasm';
import { legacyFocus } from './scripts/vite/legacy-focus';

// Vite defaults to recent engines. Keep these shared by production, served
// TypeScript and the separate dependency optimizer used by the dev server.
const target = ['chrome80', 'edge80', 'firefox78', 'safari14', 'ios14'];

export default defineConfig({
  plugins: [versionCourseMedia(), rapierWasm(), legacyFocus(), react()],
  build: {
    target,
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Keep the libraries cacheable across course and menu releases.
          // Pixi's dynamic imports share a preload helper with the title.
          // Assign it first or the title would fetch Pixi immediately.
          groups: [
            {
              name: 'runtime',
              test: /vite[\\/]preload-helper\.js$/,
              priority: 60,
            },
            {
              name: 'shell',
              tags: ['$initial'],
              test: /[\\/]node_modules[\\/]/,
              priority: 40,
            },
            { name: 'pixi', test: /[\\/]pixi\.js[\\/]lib[\\/]/ },
            { name: 'rapier', test: /[\\/]@dimforge[\\/]/ },
          ],
        },
      },
    },
  },
  oxc: { target },
  // This result-panel dependency is reached through the lazy game interface.
  // Prepare it before serving Pixi's dynamic chunks on a fresh local cache.
  optimizeDeps: {
    include: ['@base-ui/react/collapsible'],
    rolldownOptions: { transform: { target } },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  css: { postcss: { plugins: [tailwindcss()] } },
  server: {
    host: process.env.HOST ?? '127.0.0.1',
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
    allowedHosts: ['.localhost'],
    strictPort: true,
    watch: {
      ignored: [
        '**/output/**',
        '**/logs/**',
        '**/.playwright-cli/**',
        '**/test-results/**',
      ],
    },
  },
  preview: {
    host: process.env.HOST ?? '127.0.0.1',
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
    allowedHosts: ['.localhost'],
    strictPort: true,
  },
});
