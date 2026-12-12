import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { LocalFileResult } from '../../src/shared/lib/local-copies/types';
import { fields, git } from './git';

export const maxFileBytes = 2 * 1024 * 1024;

export function safePath(file: unknown): file is string {
  return (
    typeof file === 'string' &&
    file.length <= 4096 &&
    !path.isAbsolute(file) &&
    !file.includes('\0') &&
    (process.platform !== 'win32' || !/[\\:]/.test(file)) &&
    file
      .split('/')
      .every((part) => part && part !== '.' && part !== '..' && part.toLowerCase() !== '.git')
  );
}

export async function listFiles(root: string) {
  return [
    ...new Set(
      fields(
        await git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']),
      ).filter(safePath),
    ),
  ];
}

export async function trackedOrUnignored(root: string, file: unknown, untrackedOnly = false) {
  if (!safePath(file)) return false;
  const entries = await git(root, [
    'ls-files',
    '-z',
    ...(untrackedOnly ? [] : ['--cached']),
    '--others',
    '--exclude-standard',
    '--',
    file,
  ]);
  return fields(entries).includes(file);
}

export async function readWorkingFile(root: string, file: string): Promise<LocalFileResult> {
  if (!safePath(file)) return { kind: 'unavailable' };
  const target = path.join(root, file);
  try {
    // Reject symlinks in the full chain, including links that resolve inside the copy.
    const canonical = await realpath(target);
    if (canonical !== target || !(await lstat(target)).isFile()) return { kind: 'unavailable' };
    const handle = await open(
      target,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
    );
    try {
      const stat = await handle.stat();
      const current = await lstat(target);
      if (
        !stat.isFile() ||
        !current.isFile() ||
        current.dev !== stat.dev ||
        current.ino !== stat.ino ||
        (await realpath(target)) !== target
      )
        return { kind: 'unavailable' };
      if (stat.size > maxFileBytes) return { kind: 'tooLarge' };
      const buffer = Buffer.allocUnsafe(maxFileBytes + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead > maxFileBytes) return { kind: 'tooLarge' };
      const content = buffer.subarray(0, bytesRead);
      if (content.includes(0)) return { kind: 'binary' };
      try {
        return { kind: 'text', text: new TextDecoder('utf-8', { fatal: true }).decode(content) };
      } catch {
        return { kind: 'binary' };
      }
    } finally {
      await handle.close();
    }
  } catch {
    return { kind: 'unavailable' };
  }
}
