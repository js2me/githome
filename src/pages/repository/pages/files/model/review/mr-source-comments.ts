import {
  actionBound,
  computed,
  type ObservableMap,
  observable,
  reaction,
  runInAction,
} from '@xmob/core';
import { CreateMrComment } from '@/features/merge-requests/model/create-mr-comment';
import { MergeRequestGitDiff } from '@/features/merge-requests/model/mr-git-diff';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { cacheMergeRequestDiscussion } from '@/shared/api/gitlab/queries/merge-requests/cache';
import {
  createMergeRequestDetailQuery,
  createMergeRequestDiscussionsQuery,
} from '@/shared/api/gitlab/queries/merge-requests/detail';
import { CommentDraft } from '@/shared/lib/diff/review-session/drafts';
import {
  type ChangeFileStatus,
  getChangeFileStatus,
} from '@/shared/lib/file-tree/build-changes-tree';
import { createReviewDiscussionIndex } from '@/shared/lib/gitlab/discussions/diff-discussions';
import type { FilesPageVM } from '../vm';
import { matchMrFileSide, sourceLinePositions } from './line-positions';
import { placeSourceThreads } from './source-threads';

const positiveId = (value?: string | null) => {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
};

interface Draft {
  anchor: number;
  start: number;
  end: number;
  comment: CommentDraft;
}

// Files page models are recreated when navigating away and back.
const workspaceDrafts = new WeakMap<Workspace, ObservableMap<string, Draft>>();

function getWorkspaceDrafts(workspace: Workspace) {
  const existing = workspaceDrafts.get(workspace);
  if (existing) return existing;

  const drafts = observable.map<string, Draft>(undefined, { deep: false });
  workspaceDrafts.set(workspace, drafts);
  return drafts;
}

export class MrSourceComments {
  private readonly detailQuery;
  private readonly discussionsQuery;
  private readonly diff;
  readonly mutation;
  private readonly drafts;
  @observable private accessor postedKey: string | null = null;

  constructor(private readonly page: FilesPageVM) {
    const { globals, unmountSignal } = page;
    this.drafts = getWorkspaceDrafts(globals);
    const params = () => {
      const { projectId } = page;
      const iid = this.iid;
      return projectId !== null && iid
        ? { projectId, mergeRequestIid: iid }
        : false;
    };
    this.detailQuery = createMergeRequestDetailQuery({
      globals,
      abortSignal: unmountSignal,
      params,
    });
    this.diff = new MergeRequestGitDiff({
      globals,
      abortSignal: unmountSignal,
      params: () => this.target,
      getMergeRequestDetail: () => this.detailQuery.data ?? null,
      getRequestedVersionId: () => this.versionId,
    });
    const discussions = createMergeRequestDiscussionsQuery({
      globals,
      abortSignal: unmountSignal,
      params: () => (this.sourceSide ? params() : false),
    });
    this.discussionsQuery = discussions;
    reaction(
      () =>
        discussions.hasNextPage &&
        !discussions.isFetching &&
        !discussions.isFetchNextPageError,
      (loadMore) => {
        if (loadMore) void discussions.fetchNextPage();
      },
      { fireImmediately: true, signal: unmountSignal },
    );
    this.mutation = new CreateMrComment({
      globals,
      params: () => (this.context ? this.target : false),
      getDiffRefs: () => this.refs,
      onDiscussionCreated: (
        discussion,
        { connection, project, mergeRequestIid },
      ) =>
        cacheMergeRequestDiscussion(
          connection,
          project.id,
          mergeRequestIid,
          discussion,
        ),
    });
  }

  @computed get iid() {
    return positiveId(this.page.globals.query.data.fromMr);
  }

  @computed get versionId() {
    return positiveId(this.page.globals.query.data.fromMrVersion);
  }

  @computed private get target() {
    const { project, projectId } = this.page;
    const iid = this.iid;
    return project && project.id === projectId && iid
      ? { project, mergeRequestIid: iid }
      : false;
  }

  @computed private get refs() {
    if (!this.versionId) return this.detailQuery.data?.diff_refs;
    const version = this.diff.selectedVersion;
    return version
      ? {
          base_sha: version.base_commit_sha,
          head_sha: version.head_commit_sha,
          start_sha: version.start_commit_sha,
        }
      : undefined;
  }

  @computed private get sourceSide() {
    const { ref } = this.page;
    const refs = this.refs;
    if (!ref || !refs) return undefined;
    if (ref === refs.head_sha) return 'new';
    return ref === refs.base_sha ? 'old' : undefined;
  }

  @computed get fileStatuses() {
    const statuses = new Map<string, ChangeFileStatus>();
    const side = this.sourceSide;
    if (!side) return statuses;
    for (const change of this.diff.displayChanges ?? []) {
      if (side === 'new' && change.deleted_file) continue;
      if (side === 'old' && change.new_file) continue;
      const path = side === 'new' ? change.new_path : change.old_path;
      statuses.set(path, getChangeFileStatus(change));
    }
    return statuses;
  }

  @computed private get discussionIndex() {
    return createReviewDiscussionIndex(
      this.discussionsQuery.data?.pages.flatMap(({ items }) => items) ?? [],
    );
  }

  @computed get threads() {
    const { selectedFilePath: path, ref, fileContent, isImageFile } = this.page;
    const side = this.sourceSide;
    if (!path || !ref || !side || !this.refs) return undefined;
    const paths = { old_path: path, new_path: path };
    const change = matchMrFileSide(
      this.diff.displayChanges ?? [],
      path,
      ref,
      this.refs,
    )?.change;
    const discussions = this.discussionIndex.forChange(change ?? paths);
    if (!discussions.length) return undefined;
    return placeSourceThreads(discussions, {
      side,
      ref,
      path,
      content: isImageFile ? null : fileContent,
    });
  }

  @computed private get context() {
    const { selectedFilePath, ref, isImageFile, connection } = this.page;
    const refs = this.refs;
    if (
      isImageFile ||
      !selectedFilePath ||
      !ref ||
      !connection ||
      !this.target ||
      !refs?.start_sha ||
      !refs.base_sha ||
      !refs.head_sha
    )
      return undefined;
    if (ref !== refs.head_sha && ref !== refs.base_sha) return undefined;
    const changes = this.diff.changes;
    if (!changes) return undefined;
    const match = matchMrFileSide(changes, selectedFilePath, ref, refs);
    if (!match) return undefined;
    const position = sourceLinePositions(match.change, match.side);
    if (!position) return undefined;
    const revision = this.diff.revision;
    if (!revision) return undefined;
    const key = JSON.stringify([revision, match.side, selectedFilePath]);
    return { key, position, change: match.change };
  }

  get enabled() {
    return Boolean(this.context);
  }

  @computed get loading() {
    if (!this.iid) return false;
    if (
      this.detailQuery.isLoading ||
      (this.versionId && this.diff.versionsQuery.isLoading)
    )
      return true;
    const { refs } = this;
    return Boolean(
      refs &&
        (this.page.ref === refs.head_sha || this.page.ref === refs.base_sha) &&
        this.diff.isLoading,
    );
  }

  get posted() {
    return this.context?.key === this.postedKey;
  }

  get draft() {
    const key = this.draftKey;
    return key ? this.drafts.get(key) : undefined;
  }

  get draftKey() {
    return this.context?.key;
  }

  canComment = (line: number) => Boolean(this.context?.position(line));

  @actionBound select(line: number, extend: boolean) {
    const context = this.context;
    if (!context?.position(line) || this.mutation.isSubmitting) return;
    const draft = this.draft;
    if (!extend && draft?.start === line && draft.end === line) {
      this.cancel();
      return;
    }
    const anchor = extend ? (draft?.anchor ?? line) : line;
    this.drafts.set(context.key, {
      anchor,
      start: Math.min(anchor, line),
      end: Math.max(anchor, line),
      comment: draft?.comment ?? new CommentDraft(),
    });
    this.postedKey = null;
    this.mutation.clearSubmitError();
  }

  @actionBound setBody(body: string) {
    const { draft } = this;
    if (draft) draft.comment.body = body;
  }

  @actionBound cancel() {
    if (this.context) this.drafts.delete(this.context.key);
    this.mutation.clearSubmitError();
  }

  @actionBound async submit(body: string) {
    const { context, draft } = this;
    if (!context || !draft || this.mutation.isSubmitting) return;
    const start = context.position(draft.start);
    const end = context.position(draft.end);
    if (!start || !end) return;

    const success = await this.mutation.submit({
      body,
      oldPath: context.change.old_path,
      newPath: context.change.new_path,
      oldLine: end.oldLine,
      newLine: end.newLine,
      lineRange: draft.start !== draft.end ? { start, end } : undefined,
    });
    if (!success) return;
    runInAction(() => {
      if (
        this.drafts.get(context.key) === draft &&
        draft.comment.body === body
      ) {
        this.drafts.delete(context.key);
      }
      this.postedKey = context.key;
    });
  }
}
