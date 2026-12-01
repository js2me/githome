import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getPipelineTestReport,
  getPipelineTestReportSummary,
} from './get-test-report';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};
const suite = {
  name: 'verify',
  total_count: 278,
  total_time: 602.6,
  success_count: 275,
  failed_count: 1,
  skipped_count: 2,
  error_count: 0,
};
const total = {
  count: 278,
  time: 602.6,
  success: 275,
  failed: 1,
  skipped: 2,
  error: 0,
};
const test = {
  name: 'renders all stages',
  status: 'failed',
  execution_time: 0.091,
  classname: 'Pipeline',
  file: 'pipeline.test.ts',
  stack_trace: 'expected all stages',
  system_output: 'stage not found',
  attachment_url: '/team/app/-/jobs/1/artifacts/file/test.png',
};
const fetchMock = vi.fn<typeof fetch>();
const page = (body: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { headers });

describe('GitLab pipeline test reports', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads the badge and suites without downloading test cases', async () => {
    const summary = { total, test_suites: [suite] };
    fetchMock.mockResolvedValueOnce(page(summary));
    await expect(
      getPipelineTestReportSummary(connection, 4, 53722003),
    ).resolves.toEqual(summary);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/v4/projects/4/pipelines/53722003/test_report_summary?',
    );
  });

  it('preserves zero tests and keeps suite-level parse errors', async () => {
    const empty = {
      total: { time: 0, count: 0, success: 0, failed: 0, skipped: 0, error: 0 },
      test_suites: [],
    };
    const broken = {
      ...empty,
      test_suites: [
        { ...suite, total_count: 0, suite_error: 'JUnit XML parsing failed' },
      ],
    };
    fetchMock
      .mockResolvedValueOnce(page(empty))
      .mockResolvedValueOnce(page(broken));
    await expect(
      getPipelineTestReportSummary(connection, 1, 2),
    ).resolves.toEqual(empty);
    await expect(
      getPipelineTestReportSummary(connection, 1, 3),
    ).resolves.toEqual(broken);
  });

  it('follows explicit pagination and keeps all suite details', async () => {
    const other = { ...test, name: 'renders manual jobs', status: 'success' };
    fetchMock
      .mockResolvedValueOnce(
        page(
          { test_suites: [{ ...suite, test_cases: [test] }] },
          {
            Link: '<https://remote.invalid/example?page=2>; rel="next"',
            'X-Page': '1',
          },
        ),
      )
      .mockResolvedValueOnce(
        page(
          { test_suites: [{ ...suite, test_cases: [other] }] },
          { 'X-Page': '2' },
        ),
      );
    const { signal } = new AbortController();
    await expect(
      getPipelineTestReport(connection, 4, 53722003, signal),
    ).resolves.toEqual({
      test_suites: [{ ...suite, test_cases: [test, other] }],
    });
    const paths = fetchMock.mock.calls.map(([input, init]) => {
      expect(init?.signal).toBe(signal);
      const url = new URL(String(input), 'https://app.test');
      expect(url.href).not.toContain('remote.invalid');
      expect(url.pathname).toMatch(
        /\/projects\/4\/pipelines\/53722003\/test_report$/,
      );
      return url.searchParams.get('page');
    });
    expect(paths).toEqual(['1', '2']);
  });

  it('rejects malformed, failed and incomplete reports instead of showing empty data', async () => {
    fetchMock
      .mockResolvedValueOnce(page({ total: null, test_suites: [] }))
      .mockResolvedValueOnce(
        page({ test_suites: [{ ...suite, test_cases: [null] }] }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(
        page({ total, test_suites: [suite] }, { 'X-Next-Page': '3' }),
      );

    await expect(
      getPipelineTestReportSummary(connection, 1, 2),
    ).rejects.toThrow('invalid test report');
    await expect(getPipelineTestReport(connection, 1, 2)).rejects.toThrow(
      'invalid test report',
    );
    await expect(
      getPipelineTestReportSummary(connection, 1, 2),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      getPipelineTestReportSummary(connection, 1, 2),
    ).rejects.toThrow('invalid next page');
  });

  it('aborts before loading more report pages', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementationOnce(async () => {
      controller.abort();
      return page({ total, test_suites: [suite] }, { 'X-Next-Page': '2' });
    });
    await expect(
      getPipelineTestReportSummary(connection, 1, 2, controller.signal),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
