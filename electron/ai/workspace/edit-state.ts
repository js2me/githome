import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runGit } from './git';

export const editableCheckoutName = /^([a-f0-9]{40}|[a-f0-9]{64})-edit-[a-f0-9]{64}$/;

const markerPath = async (cwd: string, signal?: AbortSignal) =>
  join(await runGit(['-C', cwd, 'rev-parse', '--absolute-git-dir'], { signal }), 'githome-pushed');

export async function markPushed(cwd: string, revision: string, signal?: AbortSignal) {
  await writeFile(await markerPath(cwd, signal), revision);
}

export async function readPushed(cwd: string, signal?: AbortSignal) {
  const path = await markerPath(cwd, signal);
  return readFile(path, 'utf8').catch(() => undefined);
}
