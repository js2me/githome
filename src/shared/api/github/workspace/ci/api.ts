import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import { repositoryPath } from '../../paths';
import { nextGithubPage } from '../list';

export interface GithubCiItem {
  id: number;
  name: string;
  status: string;
  conclusion?: string | null;
  html_url?: string | null;
}

export interface GithubCheck extends GithubCiItem {
  details_url?: string | null;
  app?: { slug?: string | null } | null;
}

export interface GithubWorkflowRun extends GithubCiItem {
  head_sha?: string;
  head_branch?: string;
  head_repository?: { full_name?: string } | null;
  head_commit?: { message?: string | null } | null;
  run_attempt?: number;
}

export interface GithubWorkflowJob extends GithubCiItem {
  started_at?: string | null;
  completed_at?: string | null;
  runner_name?: string | null;
}

export const createGithubCiApi = (request: CloudRequest) => ({
  listChecks: async (
    repository: string,
    sha: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => {
    const { data, headers } = await request<{ check_runs: GithubCheck[] }>(
      cursor ??
        `${repositoryPath(repository)}/commits/${encodeURIComponent(sha)}/check-runs?per_page=50`,
      signal,
    );
    return { items: data.check_runs, nextCursor: nextGithubPage(headers) };
  },
  listWorkflowRuns: async (
    repository: string,
    sha: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => {
    const { data, headers } = await request<{
      workflow_runs: GithubWorkflowRun[];
    }>(
      cursor ??
        `${repositoryPath(repository)}/actions/runs?head_sha=${encodeURIComponent(sha)}&per_page=30`,
      signal,
    );
    return { items: data.workflow_runs, nextCursor: nextGithubPage(headers) };
  },
  listWorkflowJobs: async (
    repository: string,
    id: number,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => {
    const { data, headers } = await request<{ jobs: GithubWorkflowJob[] }>(
      cursor ??
        `${repositoryPath(repository)}/actions/runs/${id}/jobs?per_page=50`,
      signal,
    );
    return { items: data.jobs, nextCursor: nextGithubPage(headers) };
  },
  getJobLog: async (repository: string, id: number, signal: AbortSignal) =>
    (
      await request<string>(
        `${repositoryPath(repository)}/actions/jobs/${id}/logs`,
        signal,
        undefined,
        'GET',
        'text',
      )
    ).data,
  manageRun: async (
    repository: string,
    id: number,
    action: 'rerun' | 'cancel',
    signal: AbortSignal,
  ) => {
    await request(
      `${repositoryPath(repository)}/actions/runs/${id}/${action}`,
      signal,
      {},
      'POST',
    );
  },
});
