// Only replace the OS picker. The build's preload, main process handlers,
// repository inspection, in-memory selection and persistent store are real.
import assert from 'node:assert/strict';
import { dialog } from 'electron';

const root = process.env.GITHOME_TEST_PICKED_ROOT;
assert.ok(root);
dialog.showOpenDialog = async (_window, options) => {
  assert.deepEqual(options.properties, ['openDirectory']);
  return { canceled: false, filePaths: [root] };
};
await import('../../../dist-electron/main.js');
