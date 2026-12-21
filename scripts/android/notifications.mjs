import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript-legacy';
import { build } from 'vite';

// Run the same pure reader as the desktop app on Android without a WebView.
// Downlevel generators for interpreted Rhino on API 24+.
const [
  {
    output: [bundle],
  },
] = await build({
  configFile: false,
  resolve: { alias: { '@': path.resolve('src') } },
  build: {
    lib: {
      entry: 'src/app/model/notifications/android-session.ts',
      name: 'GitHomeNotifications',
      formats: ['iife'],
    },
    target: 'esnext',
    minify: false,
    write: false,
  },
});
const { outputText } = ts.transpileModule(bundle.code, {
  compilerOptions: { target: ts.ScriptTarget.ES5, downlevelIteration: true },
});
const output = process.argv[2];
await mkdir(output, { recursive: true });
await writeFile(path.join(output, 'notifications.js'), outputText);
