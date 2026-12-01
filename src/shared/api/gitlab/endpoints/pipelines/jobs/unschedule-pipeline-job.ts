import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabGraphql } from '../../../client';

interface UnscheduleJobResponse {
  jobUnschedule: { job: { id: string } | null; errors: string[] } | null;
}

export const unschedulePipelineJob = async (
  connection: GitLabConnection,
  jobId: number,
  signal?: AbortSignal,
): Promise<void> => {
  const { jobUnschedule } = await gitlabGraphql<UnscheduleJobResponse>(
    connection,
    `mutation UnschedulePipelineJob($id: CiBuildID!) {
      jobUnschedule(input: { id: $id }) {
        job { id }
        errors
      }
    }`,
    { id: `gid://gitlab/Ci::Build/${jobId}` },
    signal,
  );
  if (jobUnschedule?.errors.length)
    throw new Error(jobUnschedule.errors.join('\n'));
  if (!jobUnschedule?.job)
    throw new LocalizedError('common.couldNotCompleteTheAction');
};
