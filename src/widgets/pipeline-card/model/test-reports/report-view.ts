import type {
  GitLabTestCase,
  GitLabTestSuite,
} from '@/shared/api/gitlab/endpoints/pipelines/tests/types';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';

export const testsPerPage = 20;

export const suiteMetrics = [
  ['total_time', 'pipelines.testsExecutionTime'],
  ['failed_count', 'pipelines.failed'],
  ['error_count', 'pipelines.testsErrors'],
  ['skipped_count', 'pipelines.skipped'],
  ['success_count', 'pipelines.passed'],
  ['total_count', 'pipelines.testsTotal'],
] as const;

export type SuiteMetric = (typeof suiteMetrics)[number][0];
export type SuiteSort = { key: SuiteMetric; ascending: boolean };

export interface TestCaseRow {
  suite: string;
  index: number;
  test: GitLabTestCase;
}

export function filterTestCases(
  suites: readonly GitLabTestSuite[],
  suiteName: string | null,
  search: string,
): TestCaseRow[] {
  const needle = search.trim().toLowerCase();
  return suites
    .filter((suite) => suiteName === null || suite.name === suiteName)
    .flatMap((suite) =>
      suite.test_cases.flatMap((test, index) =>
        !needle ||
        [test.name, test.classname].some((part) =>
          part?.toLowerCase().includes(needle),
        )
          ? [{ suite: suite.name, test, index }]
          : [],
      ),
    );
}

export function formatTestDuration(seconds: number) {
  if (!Number.isFinite(seconds)) return '—';
  const format = (unit: 'second' | 'minute' | 'hour', value: number) =>
    new Intl.NumberFormat(getLocale(), {
      style: 'unit',
      unit,
      unitDisplay: 'short',
      maximumFractionDigits: 2,
    }).format(value);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [
    hours ? format('hour', hours) : null,
    minutes ? format('minute', minutes) : null,
    (!hours && !minutes) || seconds % 60
      ? format('second', seconds % 60)
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}

export function testStatusLabel(status: string) {
  switch (status) {
    case 'success':
      return t('pipelines.passed');
    case 'failed':
      return t('pipelines.failed');
    case 'skipped':
      return t('pipelines.skipped');
    case 'error':
      return t('pipelines.testsError');
    default:
      return status;
  }
}

export function testFileUrl(
  pipelineWebUrl: string | undefined,
  sha: string | undefined,
  file: string,
) {
  const url = pipelineWebUrl && parseWebUrl(pipelineWebUrl);
  const match = url && /^(\/.+)\/-\/pipelines\/\d+\/?$/.exec(url.pathname);
  if (
    !url ||
    !match ||
    url.username ||
    url.password ||
    !sha ||
    !/^[a-f\d]{7,64}$/i.test(sha)
  )
    return undefined;
  const parts = file.replaceAll('\\', '/').replace(/^\.\//, '').split('/');
  if (parts.some((part) => !part || part === '.' || part === '..'))
    return undefined;
  return `${url.origin}${match[1]}/-/blob/${sha}/${parts.map(encodeURIComponent).join('/')}`;
}

export function testAttachmentUrl(
  base: string | undefined,
  value?: string | null,
) {
  if (!base || !value) return undefined;
  try {
    const origin = new URL(base);
    const url = new URL(value, origin);
    if (
      url.origin !== origin.origin ||
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.username ||
      url.password
    )
      return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
