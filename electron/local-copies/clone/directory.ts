import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { LocalCopyError } from '../git';

export async function canonicalDirectory(value: string) {
  try {
    const canonical = await realpath(value);
    if ((await stat(canonical)).isDirectory()) return canonical;
  } catch {
    // The selected directory may have moved or become inaccessible.
  }
  throw new LocalCopyError('folderUnavailable');
}

export class CloneDirectory {
  constructor(private readonly file: string) {}

  get() {
    try {
      const value: unknown = JSON.parse(readFileSync(this.file, 'utf8'));
      if (typeof value === 'string' && path.isAbsolute(value)) return value;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    }
    throw new LocalCopyError('storageFailed');
  }

  async set(value: string) {
    const directory = await canonicalDirectory(value);
    try {
      const temporary = `${this.file}.tmp`;
      writeFileSync(temporary, JSON.stringify(directory), { mode: 0o600 });
      renameSync(temporary, this.file);
    } catch {
      throw new LocalCopyError('storageFailed');
    }
    return directory;
  }
}
