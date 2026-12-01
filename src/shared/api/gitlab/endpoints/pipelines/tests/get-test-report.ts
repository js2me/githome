import { buildGitlabPath, gitlabFetch } from '@/shared/api/gitlab/client';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type {
  GitLabTestReport,
  GitLabTestReportSummary,
  GitLabTestSuite,
} from './types';

const nextPage = (headers: Headers, page: number) => {
  const current = headers.get('X-Page');
  const explicitNext = headers.get('X-Next-Page');
  const nextLink = headers.get('Link')?.match(/<([^>]+)>[^,]*;\s*rel="next"/i);
  const fromLink =
    nextLink &&
    new URL(nextLink[1], 'https://gitlab.invalid').searchParams.get('page');
  if (current && Number(current) !== page)
    throw new LocalizedError('gitlab.gitlabReturnedADifferentPage');
  if (
    (explicitNext && Number(explicitNext) !== page + 1) ||
    (nextLink && Number(fromLink) !== page + 1)
  ) {
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidNextPageNumber');
  }
  if (explicitNext || nextLink) return true;
  const totalPages = Number(headers.get('X-Total-Pages'));
  if (!Number.isSafeInteger(totalPages) || totalPages < 0)
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidPageCount');
  return totalPages > page;
};

async function* fetchReportPages<T extends { test_suites: { name: string }[] }>(
  connection: GitLabConnection,
  projectId: number,
  pipelineId: number,
  endpoint: 'test_report' | 'test_report_summary',
  signal?: AbortSignal,
) {
  const path = `/projects/${projectId}/pipelines/${pipelineId}/${endpoint}`;
  // Some GitLab versions return an unpaginated report object. Only continue
  // when the server supplies explicit pagination metadata, not by suite count.
  for (let page = 1; ; page++) {
    signal?.throwIfAborted();
    const response = await gitlabFetch(
      connection,
      buildGitlabPath(path, { page, per_page: 100 }),
      signal,
    );
    const report = (await response.json()) as T;
    signal?.throwIfAborted();
    if (
      !Array.isArray(report?.test_suites) ||
      report.test_suites.some((suite) => typeof suite?.name !== 'string')
    ) {
      throw new LocalizedError('pipelines.testsInvalidReport');
    }
    const hasNextPage = nextPage(response.headers, page);
    if (!report.test_suites.length && hasNextPage)
      throw new LocalizedError('gitlab.gitlabReturnedAnEmptyIntermediatePage');
    yield report;
    if (!hasNextPage) return;
  }
}

export const getPipelineTestReportSummary = async (
  connection: GitLabConnection,
  projectId: number,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabTestReportSummary> => {
  let total: GitLabTestReportSummary['total'] | undefined;
  const suites = new Map<
    string,
    GitLabTestReportSummary['test_suites'][number]
  >();
  for await (const report of fetchReportPages<GitLabTestReportSummary>(
    connection,
    projectId,
    pipelineId,
    'test_report_summary',
    signal,
  )) {
    if (!Number.isSafeInteger(report.total?.count))
      throw new LocalizedError('pipelines.testsInvalidReport');
    total ??= report.total;
    for (const suite of report.test_suites) suites.set(suite.name, suite);
  }
  if (!total) throw new LocalizedError('pipelines.testsInvalidReport');
  return { total, test_suites: [...suites.values()] };
};

export const getPipelineTestReport = async (
  connection: GitLabConnection,
  projectId: number,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabTestReport> => {
  const suites = new Map<string, GitLabTestSuite>();
  for await (const report of fetchReportPages<GitLabTestReport>(
    connection,
    projectId,
    pipelineId,
    'test_report',
    signal,
  )) {
    for (const suite of report.test_suites) {
      if (
        !Array.isArray(suite.test_cases) ||
        suite.test_cases.some(
          (test) =>
            typeof test?.name !== 'string' ||
            typeof test.status !== 'string' ||
            [
              test.classname,
              test.file,
              test.system_output,
              test.stack_trace,
              test.attachment_url,
            ].some((value) => value != null && typeof value !== 'string'),
        )
      )
        throw new LocalizedError('pipelines.testsInvalidReport');
      const previous = suites.get(suite.name);
      suites.set(
        suite.name,
        previous
          ? {
              ...suite,
              test_cases: [...previous.test_cases, ...suite.test_cases],
            }
          : suite,
      );
    }
  }
  return { test_suites: [...suites.values()] };
};
