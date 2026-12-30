import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { readPushRules } from '@/shared/api/gitlab/endpoints/projects/push-rules/read';
import {
  canDelete,
  canEditField,
  type Field,
  keyFor,
  type PushChange,
  type PushReport,
  type PushScope,
} from '@/shared/api/gitlab/endpoints/projects/push-rules/rules';
import { savePushRules } from '@/shared/api/gitlab/endpoints/projects/push-rules/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import {
  baseline,
  type Draft,
  type Input,
  preview,
  reviewDraft,
  type Tab,
} from './draft';

type Props = PushScope & { onClose: () => void };
type Edit = Exclude<PushChange, { type: 'delete' }>;

function problem(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('pushRules.'))
    return error.key;
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return 'pushRules.denied';
  return 'pushRules.failed';
}

export class PushRulesVM extends WorkspaceVM<Props> {
  readonly scope: PushScope = {
    connection: { ...this.payload.connection },
    id: this.payload.id,
    kind: this.payload.kind,
    fullPath: this.payload.fullPath,
  };
  @observableRef accessor report: PushReport | undefined;
  @observableRef accessor draft: Draft = {};
  @observableRef accessor review: Edit | undefined;
  @observable accessor tab: Tab = 'commits';
  @observable accessor removing = false;
  @observable accessor confirmation = '';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor feedback = false;
  @observable accessor error: MessageKey | undefined;

  protected override willMount() {
    void this.refresh();
  }
  get group() {
    return this.scope.kind === 'groups';
  }
  get online() {
    return isOnline();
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
      keyFor(this.payload) === keyFor(this.scope)
    );
  }
  get title(): MessageKey {
    if (this.review) return 'approvalDefaults.review';
    if (this.removing) return 'pushRules.remove';
    return 'pushRules.title';
  }
  get editing() {
    return !this.review && !this.removing;
  }
  get dirty() {
    return Object.keys(this.draft).length > 0;
  }
  get blocked() {
    return (
      this.error === 'pushRules.changed' ||
      this.error === 'pushRules.denied' ||
      this.error === 'pushRules.uncertain'
    );
  }
  get writable() {
    return (
      !!this.report &&
      !this.report.rule?.unknown &&
      this.current &&
      this.online &&
      !this.loading &&
      !this.writing &&
      !this.blocked
    );
  }
  get canRemove() {
    return !!this.report && canDelete(this.report);
  }
  get proposal() {
    return this.report ? reviewDraft(this.report, this.draft) : undefined;
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.removing)
      return (
        this.canRemove &&
        !this.dirty &&
        this.confirmation === this.scope.fullPath
      );
    const change = this.proposal;
    return (
      !!change && !change.invalid.length && Object.keys(change.patch).length > 0
    );
  }
  get summary() {
    return (
      this.review &&
      this.report &&
      preview(this.report, this.review.patch, this.group)
    );
  }
  available(key: Field) {
    return !!this.report && canEditField(this.report, key);
  }
  getValue(key: Field) {
    return (
      this.draft[key] ?? (this.report ? baseline(this.report, key) : undefined)
    );
  }
  private clearFeedback() {
    this.feedback = false;
    if (!this.blocked) this.error = undefined;
  }
  @actionBound update(key: Field, value: Input | undefined) {
    if (!this.writable || !this.editing || !this.report || !this.available(key))
      return;
    const next = { ...this.draft };
    if (value === undefined || value === baseline(this.report, key))
      delete next[key];
    else next[key] = value;
    this.draft = next;
    this.clearFeedback();
  }
  @actionBound switchTab(tab: Tab) {
    if (!this.editing || this.writing) return;
    this.tab = tab;
    this.feedback = false;
  }
  @actionBound remove() {
    if (!this.writable || !this.canRemove || this.dirty || !this.editing)
      return;
    this.removing = true;
    this.clearFeedback();
  }
  @actionBound confirm(value: string) {
    if (this.writing || !this.removing) return;
    this.confirmation = value;
  }
  private reset() {
    this.confirmation = '';
    this.removing = false;
    this.review = undefined;
    this.draft = {};
  }
  @actionBound back() {
    if (this.writing) return;
    if (this.review) this.review = undefined;
    else if (this.removing) this.reset();
    else this.payload.onClose();
  }
  @actionBound async refresh() {
    if (!this.current || !this.online || this.loading || this.writing) return;
    this.reset();
    this.report = undefined;
    this.loading = true;
    this.error = undefined;
    this.feedback = false;
    try {
      const { report } = await readPushRules(this.scope, this.unmountSignal);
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
  @actionBound async submit() {
    if (!this.canSubmit || !this.report) return;
    this.clearFeedback();
    if (this.editing) {
      this.review = {
        type: this.report.rule ? 'edit' : 'create',
        patch: { ...this.proposal?.patch },
        confirmed: true,
      };
      return;
    }
    const change: PushChange = this.review ?? {
      type: 'delete',
      confirmation: this.confirmation,
    };
    this.writing = true;
    try {
      const saved = await savePushRules(
        this.scope,
        this.report,
        change,
        this.unmountSignal,
        () => this.current && this.online,
      );
      if (this.current)
        runInAction(() => {
          this.report = saved;
          this.reset();
          this.feedback = true;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
          this.review = undefined;
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
