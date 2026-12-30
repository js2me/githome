import { actionBound, computed, observable, observableRef } from '@xmob/core';
import type { GitLabVisibility } from '@/shared/api/gitlab/data-contracts';
import {
  allowedLevels,
  broaderThanRepository,
  dependentFeatures,
  type FeatureGroup,
  type FeatureLevel,
  featureField,
  featureGroups,
  featureNames,
  type ProjectFeature,
  type ProjectFeatureAccess,
} from '@/shared/api/gitlab/endpoints/projects/edits/features';
import type {
  Fields,
  Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { groupSummary } from './group';
import { summarizeChanges } from './summary';

const recognized = (value: unknown): value is FeatureLevel =>
  value === 'disabled' ||
  value === 'private' ||
  value === 'enabled' ||
  value === 'public';

export function presentFeatures(resource: Resource) {
  return resource.kind === 'projects'
    ? featureNames.filter((feature) =>
        recognized(resource[featureField(feature)]),
      )
    : [];
}

export class ProjectAccessDraft {
  @observableRef accessor levels: ProjectFeatureAccess = {};
  @observable accessor visibility: GitLabVisibility;
  readonly groups;
  constructor(readonly initial: Resource) {
    this.visibility = initial.visibility;
    const available = new Set(presentFeatures(initial));
    this.groups = (Object.keys(featureGroups) as FeatureGroup[])
      .map((key) => ({
        key,
        features: featureGroups[key].filter((item) => available.has(item)),
      }))
      .filter((group) => group.features.length);
    this.levels = Object.fromEntries(
      [...available].map((name) => [
        featureField(name),
        initial[featureField(name)],
      ]),
    );
  }

  @computed get needsAdjustment() {
    const fields = [
      'repository_access_level',
      ...dependentFeatures.map(featureField),
    ] as const;
    if (!fields.some((key) => this.initial[key] !== this.levels[key]))
      return [];
    return broaderThanRepository(this.levels);
  }

  @computed get invalidPages() {
    const pages = this.levels.pages_access_level;
    return (
      !!pages &&
      (this.initial.visibility !== this.visibility ||
        this.initial.pages_access_level !== pages) &&
      !allowedLevels('pages', this.visibility).includes(pages)
    );
  }

  @actionBound setVisibility(value: GitLabVisibility) {
    this.visibility = value;
  }

  @actionBound set(feature: ProjectFeature, value: string) {
    const key = featureField(feature);
    if (
      !this.levels[key] ||
      !recognized(value) ||
      !allowedLevels(feature, this.visibility).includes(value)
    )
      return;
    this.levels = { ...this.levels, [key]: value };
  }

  @actionBound matchRepository() {
    const level = this.levels.repository_access_level;
    if (!level) return;
    for (const feature of this.needsAdjustment) this.set(feature, level);
  }
}

export function changedAccess(
  resource: Resource,
  form: FormData,
  visibility: GitLabVisibility,
) {
  const result: Fields = {};
  const available = presentFeatures(resource);
  for (const feature of available) {
    const key = featureField(feature);
    const value = form.get(key);
    if (value === null || value === resource[key]) continue;
    if (
      !recognized(value) ||
      !allowedLevels(feature, visibility).includes(value)
    )
      throw new LocalizedError('management.changed');
    result[key] = value;
  }
  const next = { ...resource, ...result };
  const pages = resource.pages_access_level;
  if (
    recognized(pages) &&
    visibility !== resource.visibility &&
    !('pages_access_level' in result) &&
    !allowedLevels('pages', visibility).includes(pages)
  )
    throw new LocalizedError('featureAccess.pagesHint');
  if (
    ['repository_access_level', ...dependentFeatures.map(featureField)].some(
      (field) => field in result,
    ) &&
    broaderThanRepository(next).length
  )
    throw new LocalizedError('featureAccess.incompatible');
  return result;
}

export function accessSummary(resource: Resource, fields: Fields) {
  const { rows, hints } = groupSummary(resource, fields);
  const visibility = fields.visibility;
  if (visibility && visibility !== resource.visibility) {
    const label = (value: unknown) =>
      t(
        value === 'public'
          ? 'group.visibilityPublic'
          : value === 'internal'
            ? 'group.visibilityInternal'
            : 'group.visibilityPrivate',
      );
    rows.push({
      label: t('group.visibility'),
      before: label(resource.visibility),
      after: label(visibility),
    });
  }
  let published = visibility === 'public';
  for (const feature of presentFeatures(resource)) {
    const key = featureField(feature);
    const before = resource[key];
    const after = fields[key];
    if (!recognized(before) || !recognized(after) || before === after) continue;
    rows.push({
      label: t(`featureAccess.${feature}`),
      before: t(`featureAccess.${before}`),
      after: t(`featureAccess.${after}`),
    });
    if (after === 'public') published = true;
  }
  summarizeChanges(resource, fields, rows, hints);
  if (published)
    hints.unshift(
      t(
        resource.kind === 'groups'
          ? 'groupPolicy.public'
          : 'featureAccess.everyone',
      ),
    );
  return { rows, hints, published };
}
export type PolicySummary = ReturnType<typeof accessSummary>;
