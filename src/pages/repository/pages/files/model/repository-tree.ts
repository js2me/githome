import {
  actionBound,
  computed,
  observable,
  observableRef,
  observableShallow,
  reaction,
  runInAction,
} from 'mobx';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FileSearchTarget } from './files/file-find';
import { sortRepositoryTreeItems } from './files/repository-tree-utils';
import { trackFileTreePanel } from './files/track-file-tree-panel';
import type { RepositoryEntry } from './sources/contracts';
import type { FilesQueryOptions } from './sources/queries';

export interface RepositoryTreeParams extends FilesQueryOptions {
  ref: () => string | null | undefined;
}

export class RepositoryTreeModel {
  @observableShallow accessor folderContents = new Map<
    string,
    RepositoryEntry[]
  >();
  @observableShallow accessor expandedPaths = new Set<string>();
  @observableShallow accessor loadingFolders = new Set<string>();
  @observableShallow accessor folderErrors = new Map<string, Error>();
  @observable accessor selectedFilePath: string | null = null;

  @observableRef accessor fileSearchTarget: FileSearchTarget | null = null;

  private revision = 0;
  private stopTrackingPanel?: () => void;

  readonly attachPanel = (panel: HTMLElement | null) => {
    this.stopTrackingPanel?.();
    this.stopTrackingPanel = panel ? trackFileTreePanel(panel) : undefined;
  };

  constructor(private readonly params: RepositoryTreeParams) {
    reaction(
      () => ({
        source: params.source(),
        ref: params.ref()?.trim(),
        filePath: this.selectedFilePath,
      }),
      ({ source, ref, filePath }, previous) => {
        const repositoryChanged =
          !previous || previous.source !== source || previous.ref !== ref;

        if (repositoryChanged) {
          this.reset();
        }

        if (!source || !ref) {
          return;
        }

        if (repositoryChanged) {
          void this.loadFolder('');
        }

        if (filePath && (repositoryChanged || previous.filePath !== filePath)) {
          this.expandFilePath(filePath);
        }
      },
      { fireImmediately: true, signal: params.abortSignal },
    );
  }

  @computed
  get rootItems() {
    return this.getFolderItems('');
  }

  @computed
  get isRootLoading() {
    return this.loadingFolders.has('');
  }

  @computed
  get rootErrorMessage() {
    return this.folderErrors.get('')?.message ?? null;
  }

  @computed
  get loadedBlobItems() {
    const blobs: RepositoryEntry[] = [];

    for (const items of this.folderContents.values()) {
      for (const item of items) {
        if (item.type === 'blob') {
          blobs.push(item);
        }
      }
    }

    return blobs;
  }

  getFolderItems(path: string) {
    const items = this.folderContents.get(path);
    return items ? sortRepositoryTreeItems(items) : [];
  }

  isFolderExpanded(path: string) {
    return this.expandedPaths.has(path);
  }

  isFolderLoading(path: string) {
    return this.loadingFolders.has(path);
  }

  getFolderError(path: string) {
    return this.folderErrors.get(path)?.message ?? null;
  }

  @actionBound
  private reset() {
    this.revision += 1;
    this.fileSearchTarget = null;
    this.folderContents.clear();
    this.expandedPaths.clear();
    this.loadingFolders.clear();
    this.folderErrors.clear();
  }

  @actionBound
  selectFile(path: string, target: FileSearchTarget | null = null) {
    this.fileSearchTarget = target;
    if (this.selectedFilePath === path) {
      this.expandFilePath(path);
      return;
    }

    this.selectedFilePath = path;
  }

  @actionBound
  clearSelectedFile() {
    this.fileSearchTarget = null;
    this.selectedFilePath = null;
  }

  private expandFilePath(path: string) {
    const segments = path.split('/');
    let current = '';

    for (let index = 0; index < segments.length - 1; index += 1) {
      current = current ? `${current}/${segments[index]}` : segments[index];

      this.expandedPaths.add(current);
      void this.loadFolder(current);
    }
  }

  @actionBound
  async toggleFolder(path: string) {
    if (this.expandedPaths.has(path)) {
      this.expandedPaths.delete(path);
      return;
    }

    this.expandedPaths.add(path);
    await this.loadFolder(path);
  }

  @actionBound
  async loadFolder(path: string) {
    if (this.folderContents.has(path) || this.loadingFolders.has(path)) {
      return;
    }

    const source = this.params.source();
    const ref = this.params.ref()?.trim();

    if (!source || !ref) {
      return;
    }

    const revision = this.revision;
    this.loadingFolders.add(path);
    this.folderErrors.delete(path);

    try {
      const items = await source.loadFolder(ref, path, this.params.abortSignal);
      if (this.params.abortSignal.aborted) return;

      runInAction(() => {
        if (revision === this.revision) {
          this.folderContents.set(path, items);
        }
      });
    } catch (error) {
      runInAction(() => {
        if (revision !== this.revision || this.params.abortSignal.aborted)
          return;

        this.folderErrors.set(
          path,
          error instanceof Error
            ? error
            : new LocalizedError('files.couldNotLoadTheFolderContents'),
        );
      });
    } finally {
      runInAction(() => {
        if (revision === this.revision) {
          this.loadingFolders.delete(path);
        }
      });
    }
  }
}
