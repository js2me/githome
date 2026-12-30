import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  checkDiscussionIssue,
  issueFailure,
} from '@/shared/api/gitlab/endpoints/merge-requests/discussion-issues/access';
import {
  createDiscussionIssue,
  validIssue,
} from '@/shared/api/gitlab/endpoints/merge-requests/discussion-issues/create';
import type { IssueProblem } from '@/shared/api/gitlab/endpoints/merge-requests/discussion-issues/target';
import { invalidateMergeRequestLists } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { MergeRequestDetailVM } from '../../merge-request-detail';

export class DiscussionIssueDialogVM extends WorkspaceVM<
  {},
  MergeRequestDetailVM
> {
  readonly source = this.parentViewModel.followUp;
  readonly snapshot = this.source.selected!;
  readonly target = this.snapshot.target;
  private readonly initialTitle = t('mrFollow.defaultTitle', {
    iid: this.target.iid,
    title: this.snapshot.mrTitle,
  })
    .replace(/\s+/g, ' ')
    .slice(0, 255);
  @observable accessor title = this.initialTitle;
  @observable accessor description = '';
  @observable accessor confidential = false;
  @observable accessor checking = false;
  @observable accessor saving = false;
  @observable accessor verified = false;
  @observable accessor failure: IssueProblem | undefined;
  @observableRef accessor prompt: (() => void) | undefined;

  @computed get receipt() {
    return this.source.receipts.get(this.snapshot.key);
  }
  @computed get result() {
    const receipt = this.receipt;
    return receipt && 'iid' in receipt ? receipt : undefined;
  }
  get dirty() {
    return (
      !this.receipt &&
      (this.title !== this.initialTitle ||
        !!this.description ||
        this.confidential)
    );
  }
  @computed get problem(): MessageKey | undefined {
    if (this.result) return undefined;
    if (this.receipt) return 'mrFollow.uncertain';
    if (this.failure) return `mrFollow.${this.failure}`;
    if (!this.source.current(this.snapshot)) return 'mrFollow.changed';
    return isOnline() ? undefined : 'connection.offline';
  }
  get showPreview() {
    return !(
      this.problem === 'mrFollow.private' ||
      this.problem === 'mrFollow.denied' ||
      this.problem === 'mrFollow.changed'
    );
  }
  get editable() {
    return !this.receipt && !this.saving && !this.prompt && this.showPreview;
  }
  get canSubmit() {
    return (
      this.editable &&
      this.verified &&
      !this.problem &&
      !this.checking &&
      validIssue(this) &&
      !this.source.blocked
    );
  }
  get canCheck() {
    return (
      this.editable &&
      this.failure &&
      this.failure !== 'invalid' &&
      isOnline() &&
      !this.checking
    );
  }

  protected willMount() {
    if (!this.receipt) void this.check();
  }
  @actionBound update(
    fields: Partial<
      Pick<DiscussionIssueDialogVM, 'title' | 'description' | 'confidential'>
    >,
  ) {
    if (!this.editable) return;
    Object.assign(this, fields);
    if (this.failure === 'invalid') this.failure = undefined;
  }
  @actionBound discard(leave: () => void) {
    if (!this.saving && !this.prompt) this.prompt = leave;
  }
  @actionBound confirmDiscard() {
    const leave = this.prompt;
    this.prompt = undefined;
    leave?.();
  }
  @actionBound cancelDiscard() {
    this.prompt = undefined;
  }
  @actionBound close() {
    if (this.saving || this.prompt) return;
    if (this.dirty) this.discard(this.source.close);
    else this.source.close();
  }
  @actionBound openIssue() {
    if (this.source.scope?.identity !== this.snapshot.identity || !this.result)
      return;
    const issue = this.result;
    this.source.close();
    this.globals.navigation.issues.open(
      this.target.projectId,
      issue.iid,
      issue.title,
      this.target.connection.id,
    );
  }
  @actionBound openList() {
    if (this.source.scope?.identity !== this.snapshot.identity || !this.receipt)
      return;
    this.source.close();
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.issues.open(
      { projectId: String(this.target.projectId) },
      { mergeQuery: false, query: accountQuery(this.target.connection.id) },
    );
  }

  private readonly current = () =>
    !this.unmountSignal.aborted &&
    this.source.selected === this.snapshot &&
    this.source.current(this.snapshot) &&
    !this.source.blocked;

  private refresh() {
    const info = this.parentViewModel.parentViewModel.mrInfo;
    this.parentViewModel.related.close();
    invalidateMergeRequestLists(this.target.connection, this.target.projectId);
    void info.refreshMetadata().catch(() => undefined);
  }

  @actionBound async check() {
    if (this.checking || this.saving || this.receipt || !this.current()) return;
    this.checking = true;
    this.verified = false;
    this.failure = undefined;
    try {
      await checkDiscussionIssue(this.target, this.unmountSignal);
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.verified = true;
        });
    } catch (error) {
      if (this.unmountSignal.aborted) return;
      const failure = issueFailure(error).reason;
      runInAction(() => {
        this.failure = failure;
      });
      if (failure === 'changed' || failure === 'private') this.refresh();
    } finally {
      runInAction(() => {
        this.checking = false;
      });
    }
  }

  @actionBound async submit() {
    if (!this.canSubmit || !this.current()) return;
    this.saving = true;
    try {
      const result = await createDiscussionIssue(
        this.target,
        this,
        this.unmountSignal,
        this.current,
      );
      if (this.unmountSignal.aborted) return;
      runInAction(() => this.source.receipts.set(this.snapshot.key, result));
      this.refresh();
    } catch (error) {
      if (this.unmountSignal.aborted) return;
      const failure = issueFailure(error).reason;
      runInAction(() => {
        if (failure === 'uncertain')
          this.source.receipts.set(this.snapshot.key, {
            uncertain: true,
            title: this.title.trim(),
          });
        this.failure = failure;
      });
      if (
        failure === 'uncertain' ||
        failure === 'changed' ||
        failure === 'private'
      )
        this.refresh();
    } finally {
      runInAction(() => {
        this.saving = false;
      });
    }
  }
}
