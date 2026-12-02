import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitLabGraphqlError, gitlabGraphql } from '../../client';

interface FrequentProjectsResponse {
  frecentProjects?: Array<{ id: string } | null> | null;
}

export async function getFrequentProjectIds(
  connection: GitLabConnection,
  signal?: AbortSignal,
): Promise<number[]> {
  let response: FrequentProjectsResponse;
  try {
    response = await gitlabGraphql<FrequentProjectsResponse>(
      connection,
      'query GitHomeFrecentProjects { frecentProjects { id } }',
      undefined,
      signal,
    );
  } catch (error) {
    // Cache capability misses for older versions just like an empty ranking.
    if (
      error instanceof GitLabGraphqlError &&
      error.errors.some(
        ({ extensions, message }) =>
          extensions?.code === 'undefinedField' &&
          (extensions.fieldName === 'frecentProjects' ||
            message.includes('frecentProjects')),
      )
    )
      return [];
    throw error;
  }

  return (response.frecentProjects ?? []).flatMap((project) => {
    const id = Number(
      /^gid:\/\/gitlab\/Project\/(\d+)$/.exec(project?.id ?? '')?.[1],
    );
    return Number.isSafeInteger(id) && id > 0 ? [id] : [];
  });
}
