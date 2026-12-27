import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  listenForLocalGitRefresh,
  localCopiesApi,
} from '@/shared/lib/local-copies/platform';
import type {
  LocalCheckout,
  LocalCopyScope,
  LocalFileResult,
} from '@/shared/lib/local-copies/types';
import { buildLocalTree, type LocalFileNode } from './tree';

export class LocalFilesVM extends WorkspaceVM<LocalCopyScope & { id: string }> {
  @observableRef accessor checkout: LocalCheckout | null = null;
  @observableRef accessor tree: LocalFileNode[] = [];
  readonly expanded = observable.set<string>();
  @observable accessor file = '';
  @observableRef accessor content: LocalFileResult | null = null;
  @observable accessor loading = false;
  @observable accessor fileLoading = false;
  @observable accessor error = '';
  @observable accessor fileError = '';
  private generation = 0;

  willMount() {
    void this.refresh();
    listenForLocalGitRefresh(this.onFocus, this.unmountSignal);
  }

  private onFocus = () => {
    void this.refresh();
  };

  @actionBound async refresh() {
    if (this.loading) return;
    const api = localCopiesApi();
    this.loading = true;
    this.error = '';
    try {
      const { id, connectionId, projectId } = this.payload;
      if (!api) throw new LocalCopyUiError('localCopies.folderUnavailable');
      const checkout = unwrapLocal(await api.inspect(id));
      if (
        checkout.entry.connectionId !== connectionId ||
        checkout.entry.projectId !== projectId
      )
        throw new LocalCopyUiError('localCopies.folderUnavailable');
      const files = unwrapLocal(await api.files(id));
      if (this.unmountSignal.aborted) return;
      runInAction(() => {
        this.checkout = checkout;
        this.tree = buildLocalTree(files);
      });
      if (this.file) await this.select(this.file);
    } catch (error) {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.generation++;
          this.checkout = null;
          this.tree = [];
          this.content = null;
          this.fileLoading = false;
          this.error = localError(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  @actionBound toggle(path: string) {
    if (this.expanded.has(path)) this.expanded.delete(path);
    else this.expanded.add(path);
  }

  @actionBound async select(path: string) {
    const api = localCopiesApi();
    if (!api || !this.checkout) return;
    const generation = ++this.generation;
    this.file = path;
    this.fileLoading = true;
    this.content = null;
    this.fileError = '';
    try {
      const content = unwrapLocal(await api.readFile(this.payload.id, path));
      if (!this.unmountSignal.aborted && generation === this.generation)
        runInAction(() => {
          this.content = content;
        });
    } catch (error) {
      if (!this.unmountSignal.aborted && generation === this.generation)
        runInAction(() => {
          this.fileError = localError(error);
        });
    } finally {
      if (generation === this.generation)
        runInAction(() => {
          this.fileLoading = false;
        });
    }
  }
}
