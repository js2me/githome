import { actionBound, computed } from '@xmob/core';
import { forgeKey } from '@/shared/lib/forge/keys';
import { createForgeList } from '@/shared/lib/forge/queries';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { GithubReviewModel } from '../review';

class ReviewPart {
  constructor(readonly review: GithubReviewModel) {}
}

export class GithubReviewCommits extends ReviewPart {
  @computed get scope() {
    const { scope, revision } = this.review;
    return scope && revision ? { ...scope, revision } : null;
  }

  @computed get selectedSha() {
    return this.scope
      ? this.review.parent.globals.query.data.commit || null
      : null;
  }

  readonly history = createForgeList(
    this.review.parent.unmountSignal,
    () => this.scope,
    ({ session, resource, revision }) =>
      forgeKey(
        session,
        'pull-commits',
        resource.repositoryId,
        resource.number,
        revision.head,
      ),
    ({ github, resource }, cursor, signal) =>
      github.listPullCommits(resource, cursor, signal),
  );

  @computed get selected() {
    const sha = this.selectedSha;
    return this.history.data?.pages
      .flatMap(({ items }) => items)
      .find((item) => item.sha === sha);
  }

  readonly changes = createForgeList(
    this.review.parent.unmountSignal,
    () => {
      const { scope, selected } = this;
      return scope && selected ? { ...scope, commit: selected.sha } : null;
    },
    ({ session, resource, commit }) =>
      forgeKey(session, 'commit-files', resource.repositoryId, commit),
    ({ github, resource, revision, commit }, cursor, signal) =>
      github.listCommitFiles(
        revision.headRepository ?? resource.repositoryId,
        commit,
        cursor,
        signal,
      ),
  );

  @actionBound select(commit: string | null) {
    this.review.parent.globals.query.update(
      { commit, view: null, file: null },
      false,
    );
  }

  private async load(path: string, sha: string, signal: AbortSignal) {
    const scope = this.scope;
    if (!scope) throw new LocalizedError('forge.previewUnavailable');
    const { github, resource, revision } = scope;
    return github.getCommitFile(
      revision.headRepository ?? resource.repositoryId,
      path,
      sha,
      signal,
    );
  }

  loadText = async (path: string, sha: string) => {
    const { text } = await this.load(
      path,
      sha,
      this.review.parent.unmountSignal,
    );
    if (text == null) throw new LocalizedError('forge.previewUnavailable');
    return text;
  };

  loadImage = async (path: string, sha: string, signal: AbortSignal) => {
    const combined = AbortSignal.any([
      this.review.parent.unmountSignal,
      signal,
    ]);
    const { image } = await this.load(path, sha, combined);
    if (!image) throw new LocalizedError('forge.previewUnavailable');
    return (await fetch(image, { signal: combined })).blob();
  };
}
