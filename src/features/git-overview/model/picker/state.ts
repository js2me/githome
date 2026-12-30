import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import {
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import type { LocalDiscovery } from '@/shared/lib/local-copies/sync';
import type { LocalCheckout } from '@/shared/lib/local-copies/types';
import { isOnline } from '@/shared/lib/query/connectivity';
import { sameScope } from '../updates/batch';
import type { GitOverviewVM } from '../vm';
import { localCandidates, type Match, matchCopies } from './discovery';

type Scope = Pick<GitLabConnection, 'id' | 'gitlabUrl' | 'credentialsRevision'>;

export class CopyPicker {
  readonly dialog = createRef<HTMLDialogElement>();
  private readonly api = localCopiesApi();
  @observableRef accessor matches: Match[] = [];
  @observableRef accessor source: LocalDiscovery | undefined;
  @observable accessor local = false;
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor query = '';
  @observable accessor completed = 0;
  @observable accessor total = 0;
  @observable accessor stopping = false;
  @observable accessor registered = 0;
  private operation?: AbortController;
  @observableRef private accessor scope: Scope | undefined;
  private choices: Match[] = [];
  private verified: string[] = [];
  readonly checked = observable.set<string>();

  constructor(private readonly overview: GitOverviewVM) {}

  get available() {
    return !!this.api?.pickCopies && !!this.api.registerCopy;
  }
  get canDiscover() {
    return this.available && !!this.api?.findCopies;
  }
  get hasResult() {
    return !!this.source || !!this.matches.length;
  }
  get server() {
    return this.scope?.gitlabUrl;
  }
  get disabled() {
    return this.busy || this.overview.busy;
  }
  get offline() {
    return this.local && !isOnline();
  }
  get changed() {
    const connection = this.overview.globals.stores.settings.activeConnection;
    return !!this.scope && (!connection || !sameScope(connection, this.scope));
  }
  get canConfirm() {
    return (
      this.selected.length > 0 &&
      !this.disabled &&
      !this.offline &&
      !this.changed
    );
  }
  @computed get visible() {
    const query = this.query.trim().toLowerCase();
    return query
      ? this.matches.filter((item) =>
          [item.path, item.project?.path, item.candidate].some((text) =>
            text?.toLowerCase().includes(query),
          ),
        )
      : this.matches;
  }
  selectable(item: Match) {
    return this.local ? !!item.candidate && !item.registered : !!item.project;
  }
  @computed get selected() {
    return this.matches.filter(
      (item) => this.selectable(item) && this.checked.has(item.id),
    );
  }
  @computed get selectableRows() {
    return this.visible.filter((item) => this.selectable(item));
  }
  @computed get selectedCount() {
    return this.selectableRows.filter((item) => this.checked.has(item.id))
      .length;
  }
  @actionBound toggle(id: string) {
    if (
      this.disabled ||
      !this.matches.some((item) => item.id === id && this.selectable(item))
    )
      return;
    if (!this.checked.delete(id)) this.checked.add(id);
  }
  @actionBound selectVisible(check: boolean) {
    if (this.disabled) return;
    for (const item of this.selectableRows) {
      if (check) this.checked.add(item.id);
      else this.checked.delete(item.id);
    }
  }
  @actionBound search(text: string) {
    this.query = text;
  }
  @actionBound reset() {
    this.operation?.abort();
    this.operation = undefined;
    this.total = this.completed = 0;
    this.registered = 0;
    this.stopping = false;
    this.checked.clear();
    this.matches = [];
    this.source = undefined;
    this.scope = undefined;
    this.local = false;
    this.choices = [];
    this.verified = [];
    this.query = this.error = '';
  }

  private account() {
    this.overview.abortSignal.throwIfAborted();
    const current = this.overview.globals.stores.settings.activeConnection;
    if (!current || !this.scope || !sameScope(current, this.scope))
      throw new LocalCopyUiError('localCopies.checkoutChanged');
    return current;
  }

  @actionBound stop() {
    if (!this.operation || !this.busy) return;
    this.stopping = true;
    this.operation.abort();
  }

  @actionBound private start(total: number) {
    this.operation = new AbortController();
    this.stopping = false;
    this.total = total;
    this.completed = 0;
    this.error = '';
    this.busy = true;
    return this.operation.signal;
  }

  @actionBound private finish() {
    this.operation?.abort();
    this.operation = undefined;
    this.total = this.completed = 0;
    this.stopping = this.busy = false;
  }

  @actionBound private display(
    rows: Match[],
    local: boolean,
    selected?: string[],
  ) {
    this.local = local;
    this.query = this.error = '';
    this.matches = rows;
    this.checked.clear();
    const ids = selected && new Set(selected);
    for (const row of rows)
      if (this.selectable(row) && (!ids || ids.has(row.id)))
        this.checked.add(row.id);
    this.dialog.current?.querySelector('.gh-dialog-body')?.scrollTo(0, 0);
  }

  private async verify(
    checkouts: LocalCheckout[],
    signal = this.overview.abortSignal,
  ) {
    const connection = this.account();
    if (!isOnline()) throw new LocalCopyUiError('connection.offline');
    const rows = await matchCopies(
      checkouts,
      { ...connection },
      signal,
      () => this.account(),
      this.local
        ? () =>
            runInAction(() => {
              this.completed++;
            })
        : undefined,
    );
    this.account();
    this.display(rows, false);
  }

  @actionBound pick() {
    return this.choose(false);
  }
  @actionBound discover() {
    return this.choose(true);
  }
  @actionBound private async choose(scan: boolean) {
    const connection = this.overview.globals.stores.settings.activeConnection;
    if (!connection || !this.api?.pickCopies || this.disabled || this.hasResult)
      return;
    this.reset();
    const { id, gitlabUrl, credentialsRevision } = connection;
    this.scope = { id, gitlabUrl, credentialsRevision };
    this.busy = true;
    try {
      if (scan) {
        if (!this.api.findCopies) return;
        const source = unwrapLocal(await this.api.findCopies(id));
        if (!source) return;
        const registered = new Set(
          this.overview.rows.map((row) => row.entry.path),
        );
        this.choices = localCandidates(
          source.checkouts,
          this.account(),
          registered,
        );
        runInAction(() => {
          this.source = source;
          this.display(this.choices, true);
        });
      } else {
        const list = unwrapLocal(await this.api.pickCopies(id));
        if (!list.length) return;
        await this.verify(list);
      }
      if (this.hasResult && !this.overview.abortSignal.aborted)
        this.dialog.current?.showModal();
    } catch (error) {
      runInAction(() => {
        this.error = localError(error);
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }

  @actionBound back() {
    if (!this.disabled && this.source && !this.local)
      this.display(this.choices, true, this.verified);
  }
  @actionBound async confirm() {
    if (!this.canConfirm) return;
    if (!this.local) return this.save();
    if (!this.source) return;
    this.verified = this.selected.map((row) => row.id);
    const ids = new Set(this.verified);
    const cancel = this.start(ids.size);
    try {
      await this.verify(
        this.source.checkouts.filter(({ entry }) => ids.has(entry.id)),
        AbortSignal.any([this.overview.abortSignal, cancel]),
      );
    } catch (error) {
      if (!cancel.aborted)
        runInAction(() => {
          this.error = localError(error);
        });
    } finally {
      this.finish();
    }
  }

  @actionBound private async save() {
    if (!this.api?.registerCopy || !this.canConfirm || this.local) return;
    const selected = this.selected;
    const cancel = this.start(selected.length);
    const saved = new Set<string>();
    try {
      for (const match of selected) {
        if (cancel.aborted) return;
        const connection = this.account();
        if (!match.project) continue;
        unwrapLocal(
          await this.api.registerCopy(
            match.id,
            match.project.id,
            connection.id,
          ),
        );
        saved.add(match.id);
        this.account();
        runInAction(() => {
          this.completed++;
        });
      }
      this.reset();
      this.dialog.current?.close();
      this.overview.setFilter('', 'all');
    } catch (error) {
      runInAction(() => {
        this.error = localError(error);
      });
    } finally {
      runInAction(() => {
        if (saved.size && this.matches.length) {
          this.registered += saved.size;
          this.source = undefined;
          this.matches = this.matches.filter((item) => !saved.has(item.id));
          for (const id of saved) this.checked.delete(id);
        }
        this.finish();
      });
      if (saved.size && !this.changed && !this.overview.abortSignal.aborted)
        await this.overview.run();
    }
  }
}
