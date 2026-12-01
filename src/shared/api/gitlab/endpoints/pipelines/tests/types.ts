export interface GitLabTestSuiteSummary {
  name: string;
  total_time: number;
  total_count: number;
  success_count: number;
  failed_count: number;
  skipped_count: number;
  error_count: number;
  suite_error?: string | null;
}

export interface GitLabTestReportSummary {
  total: {
    time: number;
    count: number;
    success: number;
    failed: number;
    skipped: number;
    error: number;
    suite_error?: string | null;
  };
  test_suites: (GitLabTestSuiteSummary & { build_ids?: number[] })[];
}

export interface GitLabTestCase {
  status: string;
  name: string;
  classname?: string | null;
  file?: string | null;
  execution_time: number;
  system_output?: string | null;
  stack_trace?: string | null;
  attachment_url?: string | null;
}

export interface GitLabTestSuite extends GitLabTestSuiteSummary {
  test_cases: GitLabTestCase[];
}

export interface GitLabTestReport {
  test_suites: GitLabTestSuite[];
}
