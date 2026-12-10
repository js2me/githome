import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabPut } from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

// GitLab derives the draft status from the title, including legacy WIP prefixes.
const draftPrefixes =
  /^(?:\s*(?:\[(?:draft|wip)\]|\((?:draft|wip)\)|(?:draft|wip):)\s*)+/i;

export const setMergeRequestDraft = (
  connection: GitLabConnection,
  projectId: number,
  mergeRequestIid: number,
  title: string,
  draft: boolean,
): Promise<GitLabMergeRequestDC> =>
  gitlabPut(
    connection,
    `/projects/${projectId}/merge_requests/${mergeRequestIid}`,
    { title: draft ? `Draft: ${title}` : title.replace(draftPrefixes, '') },
  );
