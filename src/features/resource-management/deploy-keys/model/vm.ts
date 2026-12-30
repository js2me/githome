import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import {
  changed,
  type DeployKey,
  duplicate,
  isExpired,
  type KeyChange,
  type KeyReport,
  type KeyScope,
  keyFor,
  needsConfirmation,
  validTitle,
} from '@/shared/api/gitlab/endpoints/projects/deploy-keys/contracts';
import {
  identifyPublicKey,
  publicLine,
} from '@/shared/api/gitlab/endpoints/projects/deploy-keys/public';
import {
  readKeys,
  readSource,
} from '@/shared/api/gitlab/endpoints/projects/deploy-keys/read';
import { saveKey } from '@/shared/api/gitlab/endpoints/projects/deploy-keys/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';

type Props = KeyScope & { onClose: () => void };
type Pane = 'main' | 'add' | 'edit' | 'enable';
type Source = Awaited<ReturnType<typeof readSource>>;

function problem(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('deployKeys.'))
    return error.key;
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return 'deployKeys.denied';
  return 'deployKeys.failed';
}

export class DeployKeysVM extends WorkspaceVM<Props> {
  private lookup?: AbortController;
  readonly scope: KeyScope = {
    connection: { ...this.payload.connection },
    id: this.payload.id,
    fullPath: this.payload.fullPath,
  };
  readonly secure = !!globalThis.crypto?.subtle;
  @observableRef accessor report: KeyReport | undefined;
  @observableRef accessor selected: DeployKey | undefined;
  @observableRef accessor review: KeyChange | undefined;
  @observableRef accessor source: Source | undefined;
  @observable accessor pane: Pane = 'main';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor notice: MessageKey | undefined;
  @observable accessor resultId = 0;
  @observable accessor query = '';
  @observable accessor filter: 'all' | 'read' | 'write' | 'expired' = 'all';
  @observable accessor sourcePath = '';
  @observable accessor sourceQuery = '';
  @observable accessor name = '';
  @observable accessor when = '';
  @observable accessor write = false;
  @observable accessor key = '';
  @observable accessor invalidLine = false;
  @observable accessor confirmation = '';
  protected override willMount() {
    void this.refresh();
  }
  get current() {
    const { connection } = this.scope;
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.gitToken === connection.gitToken &&
      active.credentialsRevision === connection.credentialsRevision &&
      keyFor(this.scope) === keyFor(this.payload)
    );
  }
  get title(): MessageKey {
    if (this.review?.kind === 'remove') return 'deployKeys.remove';
    if (this.review) return 'approvalDefaults.review';
    return this.pane === 'main'
      ? 'deployKeys.title'
      : `deployKeys.${this.pane}`;
  }
  get online() {
    return this.current && isOnline();
  }
  get main() {
    return this.pane === 'main' && !this.review;
  }
  get busy() {
    return this.loading || this.writing;
  }
  get blocked() {
    return (
      this.error === 'deployKeys.changed' ||
      this.error === 'deployKeys.uncertain' ||
      this.error === 'deployKeys.denied'
    );
  }
  get editable() {
    return this.online && !this.busy && !this.blocked && !!this.report;
  }
  get dirty() {
    if (this.review?.kind === 'remove') return !!this.confirmation;
    if (this.pane === 'add')
      return !!(
        this.name ||
        this.key ||
        this.invalidLine ||
        this.when ||
        this.write
      );
    return (
      this.pane === 'edit' &&
      (this.name !== this.selected?.title ||
        this.write !== this.selected?.write)
    );
  }
  get canWrite() {
    return !this.selected || !isExpired(this.selected) || this.selected.write;
  }
  get badTitle() {
    return !!this.name && !validTitle(this.name.trim());
  }
  get needsPath() {
    return this.review && needsConfirmation(this.review, this.selected);
  }
  get badDate() {
    return (
      !!this.when &&
      (!Number.isFinite(Date.parse(this.when)) ||
        Date.parse(this.when) <= Date.now())
    );
  }
  get canSubmit() {
    if (!this.editable) return false;
    if (this.review)
      return !this.needsPath || this.confirmation === this.scope.fullPath;
    if (this.pane === 'enable') return !!this.sourcePath.trim() && !this.source;
    if (!validTitle(this.name.trim())) return false;
    if (this.pane === 'edit')
      return (
        !!this.selected &&
        (this.name.trim() !== this.selected.title ||
          this.write !== this.selected.write)
      );
    return (
      this.pane === 'add' &&
      this.secure &&
      !!this.key &&
      !this.invalidLine &&
      !this.badDate
    );
  }
  @computed get available() {
    const keys = this.report?.keys ?? [];
    return (
      this.source?.keys.filter(
        (key) =>
          !isExpired(key) &&
          !keys.some(
            (item) =>
              item.id === key.id || item.fingerprint === key.fingerprint,
          ),
      ) ?? []
    );
  }
  @computed get filtered() {
    const choose = this.pane === 'enable';
    const query = (choose ? this.sourceQuery : this.query).trim().toLowerCase();
    const list = choose
      ? this.available
      : (this.report?.keys ?? []).filter(
          (item) =>
            this.filter === 'all' ||
            (this.filter === 'expired'
              ? isExpired(item)
              : !isExpired(item) && item.write === (this.filter === 'write')),
        );
    if (!choose && this.resultId)
      list.sort(
        (left, right) =>
          Number(right.id === this.resultId) -
          Number(left.id === this.resultId),
      );
    return query
      ? list.filter((item) =>
          [item.title, `#${item.id}`, item.fingerprint, item.algorithm].some(
            (text) => text.toLowerCase().includes(query),
          ),
        )
      : list;
  }
  @actionBound changeSource(value: string) {
    this.sourcePath = value;
    this.source = undefined;
    this.sourceQuery = '';
    if (!this.blocked) this.error = undefined;
  }
  @actionBound changeKey(value: string) {
    // Invalid content, including a mistaken private key, never enters state.
    this.key = publicLine(value)?.line ?? '';
    this.invalidLine = !!value.trim() && !this.key;
    if (!this.blocked) this.error = undefined;
  }
  private reset() {
    this.pane = 'main';
    this.review =
      this.error =
      this.notice =
      this.selected =
      this.source =
        undefined;
    this.confirmation =
      this.name =
      this.when =
      this.key =
      this.sourcePath =
      this.sourceQuery =
        '';
    this.write = this.invalidLine = false;
    this.resultId = 0;
  }
  @actionBound start(pane: Exclude<Pane, 'main'> | 'remove', item?: DeployKey) {
    if (!this.main || !this.editable) return;
    if (
      (pane === 'edit' || pane === 'remove') &&
      (!item || !this.report?.keys.includes(item))
    )
      return;
    this.reset();
    if (pane === 'remove' && item) {
      this.selected = item;
      this.review = { kind: 'remove', id: item.id };
    } else if (pane === 'edit' && item) {
      this.pane = pane;
      this.selected = item;
      this.write = item.write;
      this.name = item.title;
    } else if (pane === 'enable' || pane === 'add') this.pane = pane;
  }
  @actionBound selectSource(item: DeployKey) {
    if (
      !this.editable ||
      this.review ||
      this.pane !== 'enable' ||
      !this.source ||
      !this.available.includes(item)
    )
      return;
    this.error = undefined;
    this.review = {
      kind: 'enable',
      source: this.source.source,
      previous: item,
    };
  }
  @actionBound back() {
    if (this.writing) return;
    if (this.main || !this.current || (this.blocked && !this.online)) {
      this.payload.onClose();
      return;
    }
    this.lookup?.abort();
    this.lookup = undefined;
    this.loading = false;
    if (this.blocked) {
      void this.refresh();
      return;
    }
    if (this.review && this.review.kind !== 'remove') {
      this.review = this.error = undefined;
      this.confirmation = '';
    } else this.reset();
  }
  @actionBound async refresh() {
    if (!this.online || this.busy) return;
    this.reset();
    this.report = undefined;
    this.loading = true;
    this.query = '';
    this.filter = 'all';
    try {
      const report = await readKeys(this.scope, this.unmountSignal);
      if (this.current)
        runInAction(() => {
          this.report = report;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  @actionBound async advance() {
    const { report, pane } = this;
    if (!report || !this.canSubmit || this.review) return;
    this.error = undefined;
    if (pane === 'edit' && this.selected) {
      this.review = {
        kind: 'edit',
        id: this.selected.id,
        title: this.name.trim(),
        write: this.write,
      };
      return;
    }
    this.loading = true;
    const request = new AbortController();
    this.lookup = request;
    const signal = AbortSignal.any([this.unmountSignal, request.signal]);
    try {
      if (pane === 'enable') {
        const source = await readSource(
          this.scope,
          this.sourcePath,
          report.actor,
          signal,
        );
        if (!signal.aborted && this.current)
          runInAction(() => {
            this.source = source;
            this.sourceQuery = '';
          });
      } else if (pane === 'add') {
        const parsed = await identifyPublicKey(this.key);
        if (signal.aborted) return;
        if (report.keys.some((row) => row.fingerprint === parsed.fingerprint))
          throw duplicate();
        if (this.current)
          runInAction(() => {
            this.review = {
              kind: 'add',
              title: this.name.trim(),
              write: this.write,
              expires: this.when ? new Date(this.when).toISOString() : null,
              key: parsed.key,
              fingerprint: parsed.fingerprint,
            };
          });
      }
    } catch (error) {
      if (!signal.aborted && this.current)
        runInAction(() => {
          this.error =
            pane === 'enable' ? 'deployKeys.badSource' : problem(error);
        });
    } finally {
      if (this.lookup === request) {
        this.lookup = undefined;
        runInAction(() => {
          this.loading = false;
        });
      }
    }
  }
  @actionBound async submit() {
    const { report, review } = this;
    if (!this.canSubmit || !report) return;
    if (!review) return this.advance();
    this.error = undefined;
    this.writing = true;
    try {
      const result = await saveKey(
        this.scope,
        report,
        review,
        this.confirmation,
        this.unmountSignal,
        () => this.online && this.review === review,
      );
      if (!this.current) throw changed();
      runInAction(() => {
        this.reset();
        this.report = result.report;
        this.query = '';
        this.filter = 'all';
        this.resultId = result.id;
        this.notice = result.matched
          ? 'deployKeys.saved'
          : 'deployKeys.partial';
      });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
