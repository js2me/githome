import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
} from '@xmob/core';
import type { GitLabNoteDC } from '@/shared/api/gitlab/data-contracts';
import type { CreatedDiscussionIssue } from '@/shared/api/gitlab/endpoints/merge-requests/discussion-issues/create';
import {
  discussionLink,
  discussionRevision,
  type IssueDiscussion,
  positive,
  unresolvedThread,
  validDiscussionId,
} from '@/shared/api/gitlab/endpoints/merge-requests/discussion-issues/target';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { MergeRequestDetailVM } from '../../merge-request-detail';

export interface DiscussionSnapshot {
  identity: string;
  key: string;
  target: IssueDiscussion;
  mrTitle: string;
  root: GitLabNoteDC;
}

export class FollowUpActions {
  @observableRef accessor selected: DiscussionSnapshot | undefined;
  readonly receipts = observable.map<
    string,
    CreatedDiscussionIssue | { uncertain: true; title: string }
  >();

  constructor(private readonly detail: MergeRequestDetailVM) {
    reaction(
      () => this.scope?.identity,
      () => {
        this.close();
        this.receipts.clear();
      },
      { signal: detail.unmountSignal },
    );
  }

  private get info() {
    return this.detail.parentViewModel.mrInfo;
  }
  @computed get scope() {
    const context = this.info.mergeContext;
    const mr = this.info.mergeRequestDetail;
    if (!context || !mr) return undefined;
    const { connection, project, mergeRequestIid } = context;
    if (
      (connection.provider && connection.provider !== 'gitlab') ||
      mr.project_id !== project.id ||
      mr.iid !== mergeRequestIid ||
      !positive(mr.id) ||
      !positive(project.id)
    )
      return undefined;
    const projectPath = project.path_with_namespace;
    const identity = JSON.stringify([
      ...gitlabConnectionKey(connection),
      project.id,
      projectPath,
      mr.id,
      mr.iid,
    ]);
    return {
      connection,
      projectId: project.id,
      projectPath,
      iid: mr.iid,
      mrId: mr.id,
      mrTitle: mr.title,
      identity,
    };
  }

  @computed private get threads() {
    return new Map(
      this.detail.activityDiscussions.map((thread) => [thread.id, thread]),
    );
  }
  @computed get blocked() {
    const info = this.info;
    return (
      this.detail.unmountSignal.aborted ||
      !isOnline() ||
      !!info.mergeRequestDiscussionsQuery.error ||
      !!info.actionInProgress ||
      !!info.updatingNoteKey ||
      !!info.deletingNoteKey ||
      !!info.resolvingDiscussionId ||
      !!info.replyingDiscussionId ||
      info.draftReview.saving ||
      this.detail.merge.isMerging
    );
  }

  private snapshot(discussionId: string, rootId: number) {
    const scope = this.scope;
    const thread = this.threads.get(discussionId);
    const root = thread?.notes[0];
    if (
      !scope ||
      !thread ||
      !root ||
      root.id !== rootId ||
      !unresolvedThread(thread)
    )
      return;
    const { connection, projectPath, projectId, iid, mrId, identity, mrTitle } =
      scope;
    const href = discussionLink(connection, projectPath, iid, rootId);
    if (!href) return;
    const target = {
      connection,
      projectPath,
      projectId,
      iid,
      mrId,
      discussionId,
      rootId,
      revision: discussionRevision(thread),
    };
    return {
      identity,
      key: JSON.stringify([identity, discussionId, rootId]),
      target,
      mrTitle,
      root,
    };
  }

  current(snapshot: DiscussionSnapshot) {
    const { discussionId, rootId, revision } = snapshot.target;
    const latest = this.snapshot(discussionId, rootId);
    return (
      !!latest &&
      latest.identity === snapshot.identity &&
      latest.target.revision === revision
    );
  }

  readonly menu = (discussionId: string, rootId: number) => {
    const scope = this.scope;
    const thread = this.threads.get(discussionId);
    if (
      !scope ||
      !thread ||
      !validDiscussionId(discussionId) ||
      thread.notes[0]?.id !== rootId ||
      thread.notes[0].system ||
      thread.individual_note
    )
      return;
    const href = discussionLink(
      scope.connection,
      scope.projectPath,
      scope.iid,
      rootId,
    );
    if (!href) return;
    return {
      href,
      disabled: this.blocked,
      followUp: unresolvedThread(thread)
        ? () => this.open(discussionId, rootId, scope.identity)
        : undefined,
    };
  };
  @actionBound private open(
    discussionId: string,
    rootId: number,
    identity: string,
  ) {
    if (this.selected || this.blocked || this.scope?.identity !== identity)
      return;
    this.selected = this.snapshot(discussionId, rootId);
  }
  @actionBound close() {
    this.selected = undefined;
  }
}
