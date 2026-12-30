import { actionBound, computed, observable, runInAction } from '@xmob/core';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import {
  createBranchFromCommit,
  validNewBranchName,
} from '@/shared/api/gitlab/endpoints/repository/commits/create-branch';
import {
  commitInitial,
  firstBranch,
} from '@/shared/api/gitlab/endpoints/repository/initial/commit';
import {
  refreshInitialRepository,
  refreshRepository,
} from '@/shared/api/gitlab/queries/repository';
import { t } from '@/shared/lib/i18n';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';
import { availableBranch, issueBranchName } from './name';
import {
  checkIssue,
  resolveIssueSource,
  type SourceKind,
  sourceOptions,
  validSource,
} from './source';

interface Props {
  scope: IssueScope;
  project: GitLabProjectDC;
  issue: GitLabIssue;
  username?: string;
  onClose: () => void;
}

export class IssueBranchVM extends IssueViewModel<Props> {
  @observable accessor kind: SourceKind = 'branches';
  @observable accessor ref = this.payload.project.default_branch ?? '';
  @observable accessor confirmed = false;
  @observable accessor initialized = false;
  @observable private accessor draft: string | undefined;
  @observable private accessor search = '';
  private timer?: ReturnType<typeof setTimeout>;
  private readonly blank = this.payload.project.empty_repo === true;
  readonly initialName = firstBranch(this.payload.project);
  readonly action = this.createAction();
  @computed get suggestion() {
    const { issue, project, username } = this.payload;
    return issueBranchName(issue, project.issue_branch_template, username);
  }
  readonly existing = this.watch(
    () => [this.suggestion],
    (signal) =>
      this.blank
        ? Promise.resolve([])
        : sourceOptions(
            this.payload.scope,
            'branches',
            `^${this.suggestion}`,
            signal,
          ),
  );
  readonly options = this.watch(
    () => [this.kind, this.search, this.empty],
    (signal) =>
      this.empty
        ? Promise.resolve([])
        : sourceOptions(this.payload.scope, this.kind, this.search, signal),
  );
  protected override willMount() {
    super.willMount();
    this.unmountSignal.addEventListener(
      'abort',
      () => clearTimeout(this.timer),
      { once: true },
    );
  }
  get empty() {
    return this.blank && !this.initialized;
  }
  @computed get name() {
    return (
      this.draft ?? availableBranch(this.suggestion, this.existing.data ?? [])
    );
  }
  get invalid() {
    if (!this.name) return '';
    if (!validNewBranchName(this.name)) return t('commits.badBranch');
    if (
      (this.blank && this.initialName === this.name) ||
      this.existing.data?.some(({ name }) => name === this.name) ||
      (this.kind === 'branches' &&
        this.options.data?.some(({ name }) => name === this.name))
    )
      return t('files.branchExists');
    return '';
  }
  get ready() {
    return (
      !this.action.pending &&
      !!this.name &&
      !this.invalid &&
      !this.existing.loading &&
      (this.empty ? this.confirmed : validSource(this.kind, this.ref))
    );
  }
  @actionBound changeName(value: string) {
    this.draft = value;
    this.action.error = undefined;
  }
  @actionBound changeRef(value: string) {
    this.ref = value;
    this.action.error = undefined;
    clearTimeout(this.timer);
    if (this.kind === 'sha') return;
    this.timer = setTimeout(
      () =>
        runInAction(() => {
          this.search = value;
        }),
      200,
    );
  }
  @actionBound changeKind(kind: SourceKind) {
    clearTimeout(this.timer);
    this.search = '';
    this.kind = kind;
    this.ref =
      kind === 'branches' ? (this.payload.project.default_branch ?? '') : '';
    this.action.error = undefined;
  }
  @actionBound approve(checked: boolean) {
    this.confirmed = checked;
  }

  @actionBound submit() {
    if (!this.ready) return;
    const { scope, issue, onClose } = this.payload;
    const { connection, projectId, workspace } = scope;
    const { kind, ref, name, empty, unmountSignal: signal } = this;
    void this.action.run(
      async () => {
        await checkIssue(scope, issue, signal);
        signal.throwIfAborted();
        let sha: string;
        if (empty) {
          const commit = await commitInitial(
            { connection, projectId, signal },
            this.initialName,
            t('initial.readme'),
            [
              {
                action: 'create',
                file_path: 'README.md',
                content: '',
              },
            ],
          );
          refreshInitialRepository(connection, projectId);
          sha = commit.id;
          // Creating the default branch and the topic branch are two writes.
          // On retry the confirmed root commit must never be sent a second time.
          runInAction(() => {
            this.initialized = true;
            this.kind = 'sha';
            this.ref = sha;
          });
        } else sha = await resolveIssueSource(scope, kind, ref, signal);
        await createBranchFromCommit(
          { connection, projectId, sha },
          name,
          signal,
        );
        refreshRepository(connection, projectId);
      },
      () => {
        onClose();
        void workspace.routes.files.open(
          { projectId },
          {
            mergeQuery: false,
            query: { account: connection.id, branch: name },
          },
        );
      },
    );
  }
}
