import type { GitLabVisibility } from '../../../data-contracts';

export const featureGroups = {
  development: [
    'repository',
    'merge_requests',
    'builds',
    'forking',
    'issues',
    'wiki',
    'snippets',
    'releases',
  ],
  delivery: [
    'pages',
    'package_registry',
    'container_registry',
    'environments',
    'feature_flags',
    'infrastructure',
  ],
  insights: [
    'analytics',
    'monitor',
    'requirements',
    'security_and_compliance',
    'model_experiments',
    'model_registry',
  ],
} as const;

export type FeatureGroup = keyof typeof featureGroups;
export type ProjectFeature = (typeof featureGroups)[FeatureGroup][number];
export type FeatureField = `${ProjectFeature}_access_level`;
export type FeatureLevel = 'disabled' | 'private' | 'enabled' | 'public';
export type ProjectFeatureAccess = Partial<
  Record<FeatureField, FeatureLevel | null>
>;

export const featureField = (name: ProjectFeature): FeatureField =>
  `${name}_access_level`;
export const featureNames = Object.values(featureGroups).flat();
export const dependentFeatures = ['merge_requests', 'builds'] as const;

export function allowedLevels(
  feature: ProjectFeature,
  visibility: GitLabVisibility,
): FeatureLevel[] {
  const levels: FeatureLevel[] = ['disabled', 'private'];
  // With Pages access control, "Everyone with access" is unavailable on
  // private projects and "Everyone" is unavailable on public projects.
  if (feature !== 'pages' || visibility !== 'private') levels.push('enabled');
  if (
    feature === 'package_registry' ||
    (feature === 'pages' && visibility !== 'public')
  )
    levels.push('public');
  return levels;
}

const rank: Record<FeatureLevel, number> = {
  disabled: 0,
  private: 1,
  enabled: 2,
  public: 3,
};

export function broaderThanRepository(levels: ProjectFeatureAccess) {
  const repository = levels.repository_access_level;
  if (!repository) return [];
  return dependentFeatures.filter((feature) => {
    const value = levels[featureField(feature)];
    return value && rank[value] > rank[repository];
  });
}
