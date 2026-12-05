import { createCommitQuery } from '@/shared/api/gitlab/queries/repository';

export const createPipelineCommitQuery = (
  options: Parameters<typeof createCommitQuery>[0],
) =>
  createCommitQuery({
    ...options,
    queryOptions: { staleTime: Infinity, retry: false },
  });

export const commitSubject = (message?: string | null) =>
  message?.trim().split(/\r?\n/, 1)[0].trim();
