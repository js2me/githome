import {
  actionBound,
  computed,
  observable,
  observableRef,
  observableShallow,
  reaction,
} from '@xmob/core';
import { createFileTreePanelRef } from '@/shared/lib/file-tree/track-file-tree-panel';
import { createFolderQuery } from '@/shared/lib/repository-files/folder-cache';
import {
  type FilesQueryOptions,
  filesQueryStatus,
} from '@/shared/lib/repository-files/queries';
import type { FileSearchTarget } from '@/shared/lib/repository-files/selection';
import { sortRepositoryTreeItems } from './files/repository-tree-utils';

export interface RepositoryTreeParams extends FilesQueryOptions {
  ref: () => string | null | undefined;
}

export class RepositoryTreeModel {
  @observableShallow private accessor folders = new Map<
    string,
    ReturnType<typeof createFolderQuery>
  >();
  @observableShallow accessor expandedPaths = new Set<string>();
  @observable accessor selectedFilePath: string | null = null;

  @observableRef accessor fileSearchTarget: FileSearchTarget | null = null;

  private revision = new AbortController();
  readonly attachPanel = createFileTreePanelRef();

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
          this.loadFolder('');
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
    return this.isFolderLoading('');
  }

  @computed
  get rootStatus() {
    return this.getFolderStatus('');
  }

  getFolderItems(path: string) {
    const items = this.folders.get(path)?.data;
    return items ? sortRepositoryTreeItems(items) : [];
  }

  isFolderExpanded(path: string) {
    return this.expandedPaths.has(path);
  }

  isFolderLoading(path: string) {
    return this.folders.get(path)?.isLoading ?? false;
  }

  getFolderStatus(path: string) {
    const query = this.folders.get(path);
    return query
      ? filesQueryStatus(query, 'files.couldNotLoadTheFolderContents')
      : null;
  }

  @actionBound
  private reset() {
    this.revision.abort();
    this.revision = new AbortController();
    this.fileSearchTarget = null;
    this.folders.clear();
    this.expandedPaths.clear();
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
      this.loadFolder(current);
    }
  }

  @actionBound
  toggleFolder(path: string) {
    if (this.expandedPaths.has(path)) {
      this.expandedPaths.delete(path);
      return;
    }

    this.expandedPaths.add(path);
    this.loadFolder(path);
  }

  private loadFolder(path: string) {
    const existing = this.folders.get(path);
    if (existing) {
      if (existing.isError && !existing.isFetching) void existing.refetch();
      return;
    }

    const source = this.params.source();
    const ref = this.params.ref()?.trim();

    if (!source || !ref) {
      return;
    }

    const signal = AbortSignal.any([
      this.params.abortSignal,
      this.revision.signal,
    ]);
    this.folders.set(path, createFolderQuery(source, ref, path, signal));
  }
}
