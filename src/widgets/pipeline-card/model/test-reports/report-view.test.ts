import { describe, expect, it } from 'vitest';
import type { GitLabTestSuite } from '@/shared/api/gitlab/endpoints/pipelines/tests/types';
import {
  filterTestCases,
  formatTestDuration,
  testAttachmentUrl,
  testFileUrl,
} from './report-view';

const suites: GitLabTestSuite[] = [
  {
    name: 'verify',
    total_time: 0.5,
    total_count: 2,
    success_count: 2,
    failed_count: 0,
    skipped_count: 0,
    error_count: 0,
    test_cases: [
      {
        name: 'opens pipeline',
        status: 'success',
        classname: 'Dialog',
        execution_time: 0.1,
      },
      {
        name: 'shows stages',
        status: 'success',
        classname: 'Graph',
        execution_time: 0.4,
      },
    ],
  },
  {
    name: 'e2e',
    total_time: 8,
    total_count: 1,
    success_count: 0,
    failed_count: 1,
    skipped_count: 0,
    error_count: 0,
    test_cases: [
      { name: 'renders graph', status: 'failed', execution_time: 8 },
    ],
  },
];

describe('pipeline test report display', () => {
  it('searches across case names and classes without changing case identities or suite order', () => {
    expect(filterTestCases(suites, 'verify', '  gRApH ')).toEqual([
      { suite: 'verify', index: 1, test: suites[0].test_cases[1] },
    ]);
    expect(
      filterTestCases(suites, null, 'graph').map(({ suite, test }) => [
        suite,
        test.name,
      ]),
    ).toEqual([
      ['verify', 'shows stages'],
      ['e2e', 'renders graph'],
    ]);
    expect(filterTestCases(suites, null, 'verify')).toEqual([]);
  });

  it('renders fractional seconds and avoids an extra zero seconds unit', () => {
    expect(formatTestDuration(0)).toBe('0 sec');
    expect(formatTestDuration(1.64)).toBe('1.64 sec');
    expect(formatTestDuration(60)).toBe('1 min');
    expect(formatTestDuration(69)).toBe('1 min 9 sec');
  });

  it('links repository files at the pipeline commit, including self-managed base paths', () => {
    const url = 'https://gitlab.test/git/team/app/-/pipelines/42';
    expect(testFileUrl(url, 'afeb2349', './tests/example #2.ts')).toBe(
      'https://gitlab.test/git/team/app/-/blob/afeb2349/tests/example%20%232.ts',
    );
    expect(testFileUrl(url, 'main', 'test.ts')).toBeUndefined();
    expect(testFileUrl(url, 'afeb2349', '../test.ts')).toBeUndefined();
    expect(
      testFileUrl(
        'https://user@example.com/team/app/-/pipelines/42',
        'afeb2349',
        'test.ts',
      ),
    ).toBeUndefined();
  });

  it('links attachments only within the configured GitLab origin', () => {
    const base = 'https://gitlab.test';
    expect(
      testAttachmentUrl(base, '/team/app/-/jobs/2/artifacts/test.png'),
    ).toBe('https://gitlab.test/team/app/-/jobs/2/artifacts/test.png');
    expect(testAttachmentUrl(base, '//foreign.test/image.png')).toBeUndefined();
    expect(testAttachmentUrl(base, 'javascript:alert(1)')).toBeUndefined();
  });
});
