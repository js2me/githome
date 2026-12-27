import { actionBound, computed, observable } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { type Comment, mapComment } from '@/shared/api/github/comment';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { forgeKey } from '@/shared/lib/forge/keys';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import {
  getFileReviewFingerprint,
  getReviewedFilePath,
} from '@/shared/lib/reviewed-files/fingerprint';
import { readReviewedFiles } from '@/shared/lib/reviewed-files/note';
import { ReviewSaveBatch } from '@/shared/lib/reviewed-files/save-batch';
import type { GithubReviewModel } from './review';

class GithubViewedFilesScope {
  constructor(readonly review: GithubReviewModel) {}
}

type Scope = NonNullable<GithubViewedFilesModel['scope']>;
const noteKey = ({ session, resource, username }: Scope) =>
  forgeKey(
    session,
    'repositories',
    resource.repositoryId,
    'pull-requests',
    resource.number,
    'viewed-note',
    username,
  );

function latestNote(
  server: Comment | null | undefined,
  saved: Comment | undefined,
) {
  if (!saved) return server ?? undefined;
  if (!server) return saved;
  if (server.id !== saved.id) return server.id > saved.id ? server : saved;
  return (server.updated_at ?? server.created_at) >
    (saved.updated_at ?? saved.created_at)
    ? server
    : saved;
}

export class GithubViewedFilesModel extends GithubViewedFilesScope {
  private readonly batches = observable.map<string, ReviewSaveBatch<Comment>>(
    undefined,
    { deep: false },
  );

  @computed get scope() {
    const { scope, revision, account } = this.review;
    const username = account.data?.username?.toLowerCase();
    return scope && revision && username ? { ...scope, username } : null;
  }

  readonly noteQuery = createScopedQuery({
    scope: () => this.scope,
    disabledKey: ['github-viewed-note', null],
    abortSignal: this.review.parent.unmountSignal,
    queryKey: noteKey,
    queryFn: ({ github, resource, username }, signal) =>
      github.getViewedNote(resource, username, signal),
    queryOptions: { retry: false },
  });

  @computed private get batchId() {
    return this.scope ? JSON.stringify(noteKey(this.scope)) : '';
  }

  @computed private get batch() {
    return this.batches.get(this.batchId);
  }

  @computed private get note() {
    return latestNote(this.noteQuery.data, this.batch?.note);
  }

  @computed get comment() {
    return this.note ? mapComment(this.note) : undefined;
  }

  @computed get files() {
    const files = this.note && readReviewedFiles(this.note.body);
    return new Map((files || []).map((file) => [file.path, file]));
  }

  @computed get isReady() {
    return Boolean(
      this.scope && this.noteQuery.data !== undefined && !this.noteQuery.error,
    );
  }

  @computed get error() {
    return this.batch?.failure ?? this.noteQuery.error;
  }

  pendingStatus(path: string, head: string, base: string | null) {
    const pending = this.batch?.pending.get(path);
    return pending?.head === head && pending.base === base
      ? pending.reviewed
      : undefined;
  }

  fingerprint(
    change: GitLabMergeRequestChangeDC,
    _head: string,
    _base: string | null,
    signal: AbortSignal,
  ) {
    return getFileReviewFingerprint(change, (side, path) =>
      this.review.loadBlobId(path, side === 'old' ? 'base' : 'head', signal),
    );
  }

  @actionBound setReviewed(
    change: GitLabMergeRequestChangeDC,
    head: string,
    base: string | null,
    reviewed: boolean,
    knownFingerprint?: string,
  ) {
    const { scope, batchId, isReady } = this;
    if (!scope || !isReady || !head) return;

    const batch = this.batch ?? new ReviewSaveBatch<Comment>();
    this.batches.set(batchId, batch);
    const initial = this.note;
    const path = getReviewedFilePath(change);
    const signal = new AbortController().signal;
    const file = reviewed
      ? Promise.resolve(
          knownFingerprint ?? this.fingerprint(change, head, base, signal),
        ).then((fingerprint) => ({ path, commit: head, fingerprint }))
      : Promise.resolve(null);

    batch.enqueue(
      path,
      {
        reviewed,
        head,
        base,
        file: file.then(
          (value) => ({ status: 'fulfilled', value }),
          (reason: unknown) => ({ status: 'rejected', reason }),
        ),
      },
      {
        readNote: () =>
          latestNote(
            queryClient.getQueryData<Comment | null>(noteKey(scope)) ?? initial,
            batch.note,
          ),
        saveNote: (body, id) =>
          scope.github.saveViewedNote(scope.resource, body, id, signal),
        onSaved: () => {
          const key = noteKey(scope);
          void queryClient.cancelQueries({ queryKey: key, exact: true });
          queryClient.setQueryData(key, batch.note);
        },
      },
    );
  }
}
