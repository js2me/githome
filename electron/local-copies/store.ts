import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { LocalCopyEntry, LocalCopyScope } from '../../src/shared/lib/local-copies/types';
import { LocalCopyError } from './git';

export class LocalCopyStore {
  private entries: LocalCopyEntry[] = [];
  private pending: LocalCopyEntry | undefined;
  private loadError = false;

  constructor(private readonly file: string) {
    try {
      const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (!Array.isArray(data)) throw new Error();
      this.entries = data.filter(
        (entry): entry is LocalCopyEntry =>
          entry &&
          typeof entry.id === 'string' &&
          typeof entry.path === 'string' &&
          path.isAbsolute(entry.path) &&
          typeof entry.connectionId === 'string' &&
          Number.isSafeInteger(entry.projectId) &&
          entry.projectId > 0,
      );
    } catch (error) {
      this.loadError = (error as NodeJS.ErrnoException).code !== 'ENOENT';
    }
  }

  entriesFor(connectionId: string) {
    if (this.loadError) throw new LocalCopyError('storageFailed');
    return this.entries.filter(entry => entry.connectionId === connectionId);
  }

  list(scope: LocalCopyScope) {
    if (this.loadError) throw new LocalCopyError('storageFailed');
    return this.entries.filter(
      (entry) => entry.connectionId === scope.connectionId && entry.projectId === scope.projectId,
    );
  }

  get(id: string) {
    if (this.loadError) throw new LocalCopyError('storageFailed');
    const entry = this.entries.find((entry) => entry.id === id);
    if (!entry) throw new LocalCopyError('folderUnavailable');
    return entry;
  }

  private entryFor(scope: LocalCopyScope, path: string) {
    return this.list(scope).find((entry) => entry.path === path) ?? {
      ...scope,
      id: randomUUID(),
      path,
    };
  }

  prepare(scope: LocalCopyScope, path: string) {
    this.pending = this.entryFor(scope, path);
    return this.pending;
  }

  register(scope: LocalCopyScope, path: string) {
    const entry = this.entryFor(scope, path);
    if (!this.entries.some((saved) => saved.id === entry.id)) this.save([...this.entries, entry]);
    return entry;
  }

  remember(id: string) {
    if (this.pending?.id !== id) return this.get(id);
    const entry = this.pending;
    if (!this.entries.some((saved) => saved.id === id)) this.save([...this.entries, entry]);
    this.pending = undefined;
    return entry;
  }

  forget(id: string) {
    this.get(id);
    if (this.pending?.id === id) this.pending = undefined;
    this.save(this.entries.filter((entry) => entry.id !== id));
  }

  private save(entries: LocalCopyEntry[]) {
    if (this.loadError) throw new LocalCopyError('storageFailed');
    try {
      const temp = `${this.file}.tmp`;
      writeFileSync(temp, JSON.stringify(entries), { mode: 0o600 });
      renameSync(temp, this.file);
      this.entries = entries;
    } catch {
      throw new LocalCopyError('storageFailed');
    }
  }
}
