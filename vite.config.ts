import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import xmob from '@xmob/vite-plugin';
import dotenv from 'dotenv';
import type { Plugin } from 'vite';
import electron from 'vite-plugin-electron/simple';
import solid from 'vite-plugin-solid';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { defineConfig } from 'vitest/config';
import { ScheduledPlayServer } from './electron/app-server/scheduled-plays';
import { createForgeProxyHandler } from './electron/forge-proxy';
import { handleGitlabProxyRequest } from './electron/gitlab-proxy';

const gitProxyPlugin = (version: string): Plugin => ({
  name: 'git-provider-proxy',
  configureServer(server) {
    const scheduledPlays = new ScheduledPlayServer();
    server.httpServer?.once('close', () => scheduledPlays.close());
    const handleForgeProxyRequest = createForgeProxyHandler(version);
    server.middlewares.use((req, res, next) => {
      const url = req.url ?? '';
      if (
        scheduledPlays.handle(req, res, url) ||
        handleForgeProxyRequest(req, res, url) ||
        handleGitlabProxyRequest(
          req as IncomingMessage,
          res as ServerResponse,
          url,
        )
      ) {
        return;
      }

      next();
    });
  },
});

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

export default defineConfig(({ mode, command }) => {
  const isElectron =
    process.env.ELECTRON === '1' ||
    (command === 'build' && process.env.WEB_ONLY !== '1');

  dotenv.config();
  const appVersion = process.env.GITHOME_RELEASE_VERSION ?? version;

  return {
    // Electron serves the renderer from the root of its local HTTP server.
    base: '/',
    worker: { format: 'es' },
    // The navigation worker first loads these entry points on demand.
    optimizeDeps: {
      include: [
        'typescript-legacy',
        'typescript/async',
        'typescript/ast',
        'typescript/fs',
        'typescript/wasm',
      ],
    },
    // Linked worktrees can share node_modules. Keep lazy chunks local to the running app.
    cacheDir: `.vite/${mode}/${isElectron ? 'electron' : 'web'}`,
    esbuild: { target: 'es2022' },
    plugins: [
      gitProxyPlugin(appVersion),
      viteStaticCopy({
        targets: [
          {
            src: 'node_modules/material-icon-theme/icons/*.svg',
            dest: 'file-icons',
          },
          {
            src: 'node_modules/material-icon-theme/LICENSE',
            dest: 'file-icons',
          },
          {
            src: 'node_modules/@fontsource{,-variable}/*/LICENSE',
            dest: 'licenses/fonts',
            rename: (_name, _ext, src) =>
              `${path.basename(path.dirname(src))}.txt`,
          },
        ],
      }),
      tailwindcss(),
      xmob({ compat: ['mobx', 'mobx-solid'] }),
      solid({
        ssr: mode === 'test',
        solid: mode === 'test' ? { generate: 'ssr', hydratable: false } : {},
      }),
      ...(isElectron
        ? [
            electron({
              main: {
                entry: {
                  main: 'electron/main.ts',
                  'ai-workspace-cleanup':
                    'electron/ai/workspace/maintenance/worker.ts',
                },
                vite: {
                  build: {
                    outDir: 'dist-electron',
                    rollupOptions: {
                      external: ['electron', 'electron-updater'],
                    },
                  },
                },
              },
              preload: {
                input: 'electron/preload.ts',
                vite: {
                  build: {
                    outDir: 'dist-electron',
                    rollupOptions: {
                      output: { entryFileNames: 'preload.cjs' },
                    },
                  },
                },
              },
            }),
          ]
        : []),
    ],
    define: {
      'import.meta.env.VITE_ELECTRON': JSON.stringify(isElectron),
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    test: {
      // Let Vite resolve the same xmob aliases inside the existing MobX integrations.
      server: { deps: { inline: [/mobx/, /yummies/] } },
    },
    clearScreen: false,
    server: {
      port: 1420,
      strictPort: true,
    },
  };
});
