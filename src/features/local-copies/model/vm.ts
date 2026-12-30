import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { cloneLocalProject } from '@/features/local-cloning/model/clone';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import {
  listenForLocalGitRefresh,
  localCloningApi,
  localCopiesApi,
} from '@/shared/lib/local-copies/platform';
import type {
  LocalCheckout,
  LocalCopyEntry,
} from '@/shared/lib/local-copies/types';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { cloneAddresses } from './clone-addresses';
import {
  copyScope,
  type LocalCopiesContext,
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from './context';
import { findRequests, sourceProjects } from './match';

interface Row {
  entry: LocalCopyEntry;
  checkout?: LocalCheckout;
  requests?: GitLabMergeRequestDC[];
  error?: string;
}

export class LocalCopiesVM extends WorkspaceVM<
  LocalCopiesContext & { toolbar: HTMLElement }
> {
  @observableRef accessor rows: Row[] = [];
  @observable accessor error = '';
  @observable accessor busy = false;
  @observable accessor cloning = false;
  @observableRef accessor choices: Row | null = null;
  @observableRef accessor copyToForget: LocalCopyEntry | null = null;
  readonly forgetDialog = createRef<HTMLDialogElement>();

  willMount() {
    if (!this.native) return;
    const { unmountSignal } = this;
    void this.refresh();
    listenForLocalGitRefresh(this.refreshOnFocus, unmountSignal);
  }

  private refreshOnFocus = () => {
    if (!this.busy && !this.choices && !this.copyToForget) void this.refresh();
  };

  private async resolve(checkout: LocalCheckout) {
    const { connection, project } = this.payload;
    const sources = await sourceProjects(
      checkout,
      connection,
      project,
      this.unmountSignal,
    );
    if (!sources.length)
      throw new LocalCopyUiError('localCopies.wrongRepository');
    try {
      return {
        entry: checkout.entry,
        checkout,
        requests: await findRequests(
          checkout,
          connection,
          project,
          sources,
          this.unmountSignal,
        ),
      };
    } catch (error) {
      this.unmountSignal.throwIfAborted();
      return { entry: checkout.entry, checkout, error: localError(error) };
    }
  }

  private async load(entry: LocalCopyEntry): Promise<Row> {
    const api = localCopiesApi();
    if (!api) return { entry };
    let checkout: LocalCheckout | undefined;
    try {
      checkout = unwrapLocal(await api.inspect(entry.id));
      return await this.resolve(checkout);
    } catch (error) {
      return { entry, checkout, error: localError(error) };
    }
  }

  private async refresh() {
    const api = localCopiesApi();
    if (!api || this.busy) return;
    await this.run(async () => {
      const entries = unwrapLocal(await api.list(copyScope(this.payload)));
      runInAction(() => {
        this.rows = entries.map(
          (entry) =>
            this.rows.find((row) => row.entry.id === entry.id) ?? { entry },
        );
      });
      const rows = await Promise.all(entries.map((entry) => this.load(entry)));
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.rows = rows;
        });
    });
  }

  @actionBound async add() {
    const api = localCopiesApi();
    if (!api) return;
    await this.run(async () => {
      const checkout = unwrapLocal(await api.choose(copyScope(this.payload)));
      if (!checkout || this.unmountSignal.aborted) return;
      const row = await this.resolve(checkout);
      if (this.unmountSignal.aborted) return;
      unwrapLocal(await api.remember(checkout.entry.id));
      if (this.unmountSignal.aborted) return;
      runInAction(() => {
        this.replaceRow(row);
      });
      await this.openResolved(row);
    });
  }

  get native() {
    return Boolean(localCopiesApi());
  }

  @computed get addresses() {
    return cloneAddresses(this.payload.project);
  }

  get canClone() {
    const project = this.payload.project;
    return !!(
      this.native &&
      localCloningApi() &&
      project.repository_access_level !== 'disabled' &&
      !project.marked_for_deletion_on &&
      !project.marked_for_deletion_at
    );
  }

  @actionBound async clone() {
    if (!this.canClone || this.busy) return false;
    let completed = false;
    await this.run(async () => {
      runInAction(() => {
        this.cloning = true;
      });
      try {
        const entry = await cloneLocalProject(this.payload, this.unmountSignal);
        if (!entry || this.unmountSignal.aborted) return;
        const row = await this.load(entry);
        if (this.unmountSignal.aborted) return;
        runInAction(() => {
          this.replaceRow(row);
          completed = true;
        });
      } finally {
        runInAction(() => {
          this.cloning = false;
        });
      }
    });
    return completed;
  }

  @actionBound async openEntry(entry: LocalCopyEntry) {
    await this.run(async () => {
      const row = await this.load(entry);
      if (this.unmountSignal.aborted) return;
      runInAction(() => {
        this.replaceRow(row);
      });
      await this.openResolved(row);
    });
  }

  private replaceRow(row: Row) {
    const exists = this.rows.some((item) => item.entry.id === row.entry.id);
    this.rows = exists
      ? this.rows.map((item) => (item.entry.id === row.entry.id ? row : item))
      : [...this.rows, row];
  }

  private async openResolved(row: Row) {
    if (row.error || (row.requests?.length ?? 0) > 1) {
      runInAction(() => {
        this.choices = row;
      });
    } else if (row.requests?.[0]) {
      this.openRequest(row.requests[0], row.entry.id);
    } else {
      await this.openFiles(row.entry);
    }
  }

  @actionBound openRequest(request: GitLabMergeRequestDC, localCopyId: string) {
    const { connection, project } = this.payload;
    this.choices = null;
    this.globals.navigation.mergeRequests.open(
      connection.id,
      project,
      request.iid,
      request.title,
      { localCopyId },
    );
  }

  @actionBound async openFiles(entry: LocalCopyEntry) {
    this.choices = null;
    const { connection, project } = this.payload;
    this.globals.navigation.tabState.rememberPosition();
    await this.globals.routes.files.open(
      { projectId: String(project.id) },
      {
        mergeQuery: false,
        query: { ...accountQuery(connection.id), localCopy: entry.id },
      },
    );
  }

  @actionBound dismissChoices() {
    this.choices = null;
  }

  @actionBound requestForget(entry: LocalCopyEntry) {
    const dialog = this.forgetDialog.current;
    if (!dialog || this.busy) return;
    this.copyToForget = entry;
    dialog.showModal();
  }

  @actionBound cancelForget() {
    this.forgetDialog.current?.close();
  }

  @actionBound onForgetDialogClose() {
    if (!this.forgetDialog.current?.open) this.copyToForget = null;
  }

  @actionBound async confirmForget() {
    const api = localCopiesApi();
    const entry = this.copyToForget;
    if (!api || !entry || this.busy) return;
    this.copyToForget = null;
    this.forgetDialog.current?.close();
    await this.run(async () => {
      unwrapLocal(await api.forget(entry.id));
      runInAction(() => {
        this.rows = this.rows.filter((row) => row.entry.id !== entry.id);
        if (this.choices?.entry.id === entry.id) this.choices = null;
      });
    });
  }

  @actionBound private async run(task: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.choices = null;
    try {
      await task();
    } catch (error) {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.error = localError(error);
        });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }

  get loadingMessage() {
    return this.busy && !this.cloning && !this.rows.length
      ? t('localCopies.loading')
      : '';
  }
}
