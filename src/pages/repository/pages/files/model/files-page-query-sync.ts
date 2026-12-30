import { reaction } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';

export const FILES_QUERY_KEYS = {
  branch: 'branch',
  commit: 'commit',
  file: 'file',
  lines: 'lines',
} as const;

export type FilesQueryData = {
  branch: string | null;
  commit: string | null;
  file: string | null;
  lines: string | null;
};

type FilesQueryState = Omit<FilesQueryData, 'lines'>;

export class FilesPageQuerySync {
  private syncingFromQuery = false;

  constructor(
    private readonly globals: Workspace,
    getState: () => FilesQueryState,
    applyState: (data: FilesQueryData) => void,
    isOpen: () => boolean,
    private readonly legacyDirectory: boolean,
    signal: AbortSignal,
  ) {
    reaction(
      () => ({
        isOpen: isOpen(),
        query: this.readQuery(),
      }),
      ({ isOpen, query }) => {
        if (!isOpen) {
          return;
        }

        this.syncingFromQuery = true;
        try {
          applyState(query);
        } finally {
          this.syncingFromQuery = false;
        }
      },
      { fireImmediately: true, signal },
    );

    reaction(
      () => ({
        isOpen: isOpen(),
        state: getState(),
      }),
      ({ isOpen, state }) => {
        if (!isOpen || this.syncingFromQuery) {
          return;
        }

        this.writeQuery(state);
      },
      { signal },
    );
  }

  readQuery(): FilesQueryData {
    const data = this.globals.query.data;

    const query = (name: string) =>
      typeof data[name] === 'string' ? data[name] : undefined;
    // Whitespace is part of a Git path. Normalizing it can redirect an edit to a sibling file.
    const file = query(FILES_QUERY_KEYS.file) || null;
    const directory = this.legacyDirectory ? query('dir') : undefined;
    return {
      branch: query(FILES_QUERY_KEYS.branch)?.trim() || null,
      commit: query(FILES_QUERY_KEYS.commit)?.trim() || null,
      file: file && directory ? `${directory}/${file}` : file,
      lines: query(FILES_QUERY_KEYS.lines) ?? null,
    };
  }

  private writeQuery(state: FilesQueryState) {
    const current = this.readQuery();

    if (
      current.branch === state.branch &&
      current.commit === state.commit &&
      current.file === state.file &&
      !(this.legacyDirectory && this.globals.query.data.dir)
    ) {
      return;
    }

    const sameFile =
      current.file === state.file &&
      current.commit === state.commit &&
      (current.commit !== null ||
        !current.branch ||
        current.branch === state.branch);
    this.globals.query.update(
      {
        ...(this.legacyDirectory && { dir: null }),
        [FILES_QUERY_KEYS.branch]: state.branch,
        [FILES_QUERY_KEYS.commit]: state.commit,
        [FILES_QUERY_KEYS.file]: state.file,
        [FILES_QUERY_KEYS.lines]: sameFile ? current.lines : null,
        anchor: sameFile ? this.globals.query.data.anchor : null,
      },
      { replace: true },
    );
  }
}
