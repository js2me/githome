import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { Fields, Resource } from '../management';

export const enforcementLevels = [
  'allow_bypass',
  'enforce_with_owner_override',
  'enforce_for_all_users',
] as const;

export interface PipelineSettings {
  allow_merge_on_skipped_pipeline?: boolean | null;
  automatic_rebase_enabled?: boolean;
  merge_pipelines_enabled?: boolean;
  merge_trains_enabled?: boolean;
  merge_trains_skip_train_allowed?: boolean;
  merge_train_enforcement?: (typeof enforcementLevels)[number];
  max_pipelines_per_merge_train?: number | null;
  ci_skip_branch_pipelines_for_mrs?: boolean;
  ci_allow_fork_pipelines_to_run_in_parent_project?: boolean;
  protect_merge_request_pipelines?: boolean;
}

const trains = [
  'merge_trains_enabled',
  'merge_trains_skip_train_allowed',
  'merge_train_enforcement',
  'max_pipelines_per_merge_train',
] as const;
const ci = [
  'ci_skip_branch_pipelines_for_mrs',
  'ci_allow_fork_pipelines_to_run_in_parent_project',
  'protect_merge_request_pipelines',
] as const;
export const pipelineFields = [
  'allow_merge_on_skipped_pipeline',
  'automatic_rebase_enabled',
  'merge_pipelines_enabled',
  ...trains,
  ...ci,
] as const satisfies readonly (keyof PipelineSettings)[];

export function isPipelineField(key: string): key is keyof PipelineSettings {
  return pipelineFields.some((item) => item === key);
}

export const trainLimit = (value: unknown) =>
  value === null ||
  (typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2147483647);

// GitLab can expose a false trains flag with only the merged-results feature
// licensed. The enforcement and limit settings require merge trains themselves.
function hasTrains(resource: Resource) {
  return (
    typeof resource.merge_pipelines_enabled === 'boolean' &&
    typeof resource.merge_trains_enabled === 'boolean' &&
    (resource.merge_trains_enabled ||
      trainLimit(resource.max_pipelines_per_merge_train) ||
      enforcementLevels.some(
        (item) => item === resource.merge_train_enforcement,
      ))
  );
}

export function supportsPipelineField(
  resource: Resource,
  key: keyof PipelineSettings,
) {
  if (key === 'allow_merge_on_skipped_pipeline')
    return (
      typeof resource.only_allow_merge_if_pipeline_succeeds === 'boolean' &&
      (typeof resource[key] === 'boolean' || resource[key] === null)
    );
  if (resource.kind !== 'projects') return false;
  if (trains.some((item) => item === key) && !hasTrains(resource)) return false;
  switch (key) {
    case 'merge_train_enforcement':
      return enforcementLevels.some((item) => item === resource[key]);
    case 'max_pipelines_per_merge_train':
      return trainLimit(resource[key]);
    default:
      return typeof resource[key] === 'boolean';
  }
}

type Dependencies = Pick<
  Resource,
  | 'merge_method'
  | 'only_allow_merge_if_pipeline_succeeds'
  | 'merge_pipelines_enabled'
  | 'merge_trains_enabled'
  | 'merge_train_enforcement'
>;
export function pipelineRequirement(
  key: keyof PipelineSettings,
  next: Dependencies,
) {
  switch (key) {
    case 'automatic_rebase_enabled':
      if (next.merge_method !== 'ff' && next.merge_method !== 'rebase_merge')
        return 'management.needsLinearMerge';
      break;
    case 'allow_merge_on_skipped_pipeline':
      if (!next.only_allow_merge_if_pipeline_succeeds)
        return 'management.needsSuccessfulPipeline';
      break;
    case 'merge_trains_enabled':
      if (!next.merge_pipelines_enabled) return 'management.needsMergedResults';
      break;
    case 'merge_train_enforcement':
    case 'max_pipelines_per_merge_train':
    case 'merge_trains_skip_train_allowed':
      if (!next.merge_pipelines_enabled || !next.merge_trains_enabled)
        return 'management.needsMergeTrains';
      if (key === 'merge_trains_skip_train_allowed') {
        if (next.merge_method !== 'merge') return 'management.needsMergeCommit';
        if (next.merge_train_enforcement === 'enforce_for_all_users')
          return 'management.needsBypass';
      }
      break;
  }
}

// The booleans in GET /projects/:id are effective values. While merged
// results are off, an old true train preference is indistinguishable from
// false. Persist the displayed choices when their parent becomes active.
export function preserveTrainChoices(original: Resource, fields: Fields) {
  for (const key of [
    'merge_trains_enabled',
    'merge_trains_skip_train_allowed',
  ] as const) {
    if (!supportsPipelineField(original, key) || key in fields) continue;
    if (
      pipelineRequirement(key, original) &&
      !pipelineRequirement(key, { ...original, ...fields })
    )
      fields[key] = original[key]!;
  }
}

export function checkPipelineChanges(original: Resource, fields: Fields) {
  const next = { ...original, ...fields };
  const changed = pipelineFields.filter((key) => key in fields);
  for (const key of changed) {
    const value = fields[key];
    if (
      !supportsPipelineField(original, key) ||
      (key === 'max_pipelines_per_merge_train'
        ? !trainLimit(value)
        : key === 'merge_train_enforcement'
          ? !enforcementLevels.some((option) => option === value)
          : typeof value !== 'boolean')
    )
      throw new LocalizedError('management.changed');
    const requirement = pipelineRequirement(key, next);
    if (requirement) throw new LocalizedError(requirement);
  }
  return changed.length > 0;
}

export function addPipelineDependencies(fields: Fields, checked: Set<string>) {
  for (const related of [
    [
      'only_allow_merge_if_pipeline_succeeds',
      'allow_merge_on_skipped_pipeline',
    ],
    ['merge_method', 'automatic_rebase_enabled'],
    ['merge_method', 'merge_pipelines_enabled', ...trains],
  ]) {
    if (related.some((key) => key in fields))
      for (const key of related) checked.add(key);
  }
  if (
    [...ci, 'merge_pipelines_enabled', 'merge_trains_enabled'].some(
      (key) => key in fields,
    )
  ) {
    checked.add('ci_config_path');
    checked.add('builds_access_level');
  }
}
