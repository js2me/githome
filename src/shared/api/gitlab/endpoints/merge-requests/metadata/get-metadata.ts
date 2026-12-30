import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitLabGraphqlError, gitlabGraphql } from '../../../client';

export interface MergeRequestLabelDetails {
  id: string;
  title: string;
  color: string;
  description?: string | null;
}

export interface MergeRequestPermissions {
  canUpdate?: boolean;
  canManage?: boolean;
  canPushSource?: boolean;
  canPushCode?: boolean;
  canUploadFile?: boolean;
  canCherryPick?: boolean;
  canRevert?: boolean;
  canCreatePipeline?: boolean;
  isAdministrator?: boolean;
}

export const getMergeRequestMetadata = async (
  connection: GitLabConnection,
  projectPath: string,
  iid: number,
  signal: AbortSignal,
) => {
  const load = (extended: boolean) =>
    gitlabGraphql<{
      project: {
        userPermissions: {
          createLabel: boolean;
          adminAllResources?: boolean;
          createPipeline?: boolean;
          pushCode?: boolean;
          uploadFile?: boolean;
        };
        mergeRequest: {
          commitCount?: number | null;
          userPermissions: {
            updateMergeRequest: boolean;
            adminMergeRequest?: boolean;
            pushToSourceBranch?: boolean;
            revertOnCurrentMergeRequest?: boolean;
            cherryPickOnCurrentMergeRequest?: boolean;
          };
          labels?: { nodes: MergeRequestLabelDetails[] } | null;
        } | null;
      } | null;
    }>(
      connection,
      `query MrMetadata($path: ID!, $iid: String!) {
      project(fullPath: $path) {
        userPermissions { createLabel ${extended ? 'adminAllResources createPipeline pushCode uploadFile' : ''} }
        mergeRequest(iid: $iid) {
          commitCount
          userPermissions { updateMergeRequest ${extended ? 'adminMergeRequest pushToSourceBranch revertOnCurrentMergeRequest cherryPickOnCurrentMergeRequest' : ''} }
          labels(first: 100) { nodes { id title color description } }
        }
      }
    }`,
      { path: projectPath, iid: String(iid) },
      signal,
    );
  const data = await load(true).catch((error) => {
    if (
      error instanceof GitLabGraphqlError &&
      error.errors.some(
        ({ extensions }) => extensions?.code === 'undefinedField',
      )
    ) {
      signal.throwIfAborted();
      return load(false);
    }
    throw error;
  });
  const mr = data.project?.mergeRequest;
  const project = data.project?.userPermissions;
  return {
    commitCount: mr?.commitCount ?? null,
    canUpdate: mr?.userPermissions?.updateMergeRequest,
    canManage: mr?.userPermissions?.adminMergeRequest,
    canPushSource: mr?.userPermissions?.pushToSourceBranch,
    canRevert: mr?.userPermissions?.revertOnCurrentMergeRequest,
    canCherryPick: mr?.userPermissions?.cherryPickOnCurrentMergeRequest,
    canPushCode: project?.pushCode,
    canUploadFile: project?.uploadFile,
    canCreatePipeline: project?.createPipeline,
    isAdministrator: project?.adminAllResources,
    canCreateLabel: project?.createLabel,
    labels: mr?.labels?.nodes ?? [],
  };
};
