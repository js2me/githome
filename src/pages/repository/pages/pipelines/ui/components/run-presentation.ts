import type { GitLabPipelineDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import type { PipelinesPageVM } from '../../model/vm';

export const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export const control =
  'glass-control inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold';

export type RunProps = { model: PipelinesPageVM; run: GitLabPipelineDC };

const sources: Record<string, string> = {
  get push() {
    return t('pipelines.branchOrTagUpdate');
  },
  get web() {
    return t('pipelines.gitlabInterface');
  },
  api: 'API',
  get merge_request_event() {
    return t('pipelines.mergeRequest');
  },
  get schedule() {
    return t('pipelines.schedule');
  },
  get trigger() {
    return t('pipelines.trigger');
  },
  get pipeline() {
    return t('pipelines.anotherPipeline');
  },
  get parent_pipeline() {
    return t('pipelines.parentPipeline');
  },
  get chat() {
    return t('pipelines.chat');
  },
  get external() {
    return t('pipelines.externalService');
  },
  get webide() {
    return t('pipelines.webIde');
  },
  get external_pull_request_event() {
    return t('pipelines.externalPullRequest');
  },
};

export const pipelineSources = Object.keys(sources);
export const pipelineSourceLabel = (source: string) =>
  Object.hasOwn(sources, source) ? sources[source] : source;
