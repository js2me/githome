import { computed } from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';
import { createMergeRequestReactionsQuery } from '@/shared/api/gitlab/queries/merge-requests/reactions';
import { VM } from '@/shared/lib/view-models/vm';

export class MrListReactionsVM extends VM<{
  projectId: number | null;
  mergeRequest: GitLabMergeRequestDC;
}> {
  private readonly reactions = createMergeRequestReactionsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { projectId, mergeRequest } = this.payload;
      // The group list already includes aggregate votes. Avoid a request per project and row.
      return projectId
        ? { projectId, mergeRequestIid: mergeRequest.iid }
        : null;
    },
    queryOptions: { refetchInterval: false, staleTime: 20_000 },
  });

  @computed
  get counts() {
    const awards = this.reactions.data;
    if (!awards) {
      return {
        thumbsup: this.payload.mergeRequest.upvotes ?? 0,
        thumbsdown: this.payload.mergeRequest.downvotes ?? 0,
      };
    }

    const counts = { thumbsup: 0, thumbsdown: 0 };
    for (const { name } of awards) {
      if (name === 'thumbsup' || name === 'thumbsdown') counts[name]++;
    }
    return counts;
  }
}
