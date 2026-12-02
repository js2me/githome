import { reaction } from 'mobx';
import type { Workspace } from '@/features/workspace-navigation';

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
    private readonly getState: () => FilesQueryState,
    private readonly applyState: (data: FilesQueryData) => void,
  ) {
    reaction(
      () => ({
        isOpen: globals.routes.files.isOpened,
        query: this.readQuery(),
      }),
      ({ isOpen, query }) => {
        if (!isOpen) {
          return;
        }

        this.syncingFromQuery = true;
        try {
          this.applyState(query);
        } finally {
          this.syncingFromQuery = false;
        }
      },
      { fireImmediately: true },
    );

    reaction(
      () => ({
        isOpen: globals.routes.files.isOpened,
        state: this.getState(),
      }),
      ({ isOpen, state }) => {
        if (!isOpen || this.syncingFromQuery) {
          return;
        }

        this.writeQuery(state);
      },
    );
  }

  readQuery(): FilesQueryData {
    const data = this.globals.query.data;

    return {
      branch: data[FILES_QUERY_KEYS.branch]?.trim() || null,
      commit: data[FILES_QUERY_KEYS.commit]?.trim() || null,
      file: data[FILES_QUERY_KEYS.file]?.trim() || null,
      lines: data[FILES_QUERY_KEYS.lines] ?? null,
    };
  }

  private writeQuery(state: FilesQueryState) {
    const current = this.readQuery();

    if (
      current.branch === state.branch &&
      current.commit === state.commit &&
      current.file === state.file
    ) {
      return;
    }

    this.globals.query.update(
      {
        [FILES_QUERY_KEYS.branch]: state.branch,
        [FILES_QUERY_KEYS.commit]: state.commit,
        [FILES_QUERY_KEYS.file]: state.file,
        [FILES_QUERY_KEYS.lines]:
          current.file === state.file &&
          current.commit === state.commit &&
          (current.commit !== null ||
            !current.branch ||
            current.branch === state.branch)
            ? current.lines
            : null,
      },
      { replace: true },
    );
  }
}
