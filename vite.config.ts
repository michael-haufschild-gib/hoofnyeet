import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { versionCourseMedia } from './scripts/vite/course-media';
import { audioStart } from './scripts/vite/audio-start';
import { precompressed } from './scripts/vite/precompressed';
import { rapierWasm } from './scripts/vite/rapier-wasm';
import { legacyFocus } from './scripts/vite/legacy-focus';
import { posterSources, titleDrawings } from './app/poster';

// Vite defaults to recent engines. Keep these shared by production, served
// TypeScript and the separate dependency optimizer used by the dev server.
const target = ['chrome80', 'edge80', 'firefox78', 'safari14', 'ios14'];

export default defineConfig({
  plugins: [
    {
      name: 'preload-poster',
      transformIndexHtml: {
        // Mobile Chromium's scanner can use the full screen height, then
        // preload a second size for the shorter viewport below the toolbar.
        // Activate both hints after viewport parsing, before the stylesheet.
        order: 'pre',
        handler() {
          const hints = (['buttercup', 'wordmark'] as const).map((name) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'image',
              type: 'image/avif',
              imagesrcset: posterSources(name, 'avif'),
              imagesizes: titleDrawings[name].sizes,
              fetchpriority: 'high',
            },
          }));
          return [
            {
              tag: 'template',
              injectTo: 'head',
              attrs: { id: 'poster-hints' },
              children: hints,
            },
            {
              tag: 'script',
              injectTo: 'head',
              children:
                'document.head.append(document.getElementById("poster-hints").content)',
            },
          ];
        },
      },
    },
    audioStart(),
    versionCourseMedia(),
    precompressed(),
    rapierWasm(),
    legacyFocus(),
    react(),
  ],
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
            // Combine the small shared game modules already needed by
            // the title, leaving renderer, physics and menu code lazy.
            {
              name: 'opening',
              tags: ['$initial'],
              test: /[\\/]lib[\\/]game[\\/]/,
              priority: 25,
            },
            // Pixi normally imports browserAll on demand. Eagerly merging
            // those side effects registers a pointer ticker even when the
            // renderer explicitly skips them and React owns all input.
            {
              name: 'pixi',
              test: /[\\/]pixi\.js[\\/]lib[\\/](?!(?:events|accessibility|environment-browser)[\\/]|index\.mjs)/,
            },
            {
              name: 'rapier',
              test: /[\\/]@dimforge[\\/]|[\\/]lib[\\/]game[\\/]physics-loader\.ts$/,
            },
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
