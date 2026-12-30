import { expect, it } from 'vitest';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { accessSummary } from './access';
import { accessChecks, automationChecks, projectChecks } from './fields';
import { unconfirmedSettings } from './summary';

const initial: Resource = {
  id: 51,
  kind: 'projects',
  path: 'app',
  fullPath: 'apps/app',
  name: 'App',
  visibility: 'private',
  default_branch: 'main',
  description: 'Before',
  pending: false,
  merge_method: 'merge',
  squash_option: 'always',
  ci_config_path: null,
};
it('includes all saved changes across tabs for a sensitive edit', () => {
  const change = {
    default_branch: 'production',
    path: 'web',
    description: 'After',
    name: 'Web',
    topics: ['iOS', 'Web'],
    merge_method: 'ff',
    squash_option: 'default_off',
    merge_requests_template: '# Summary\n\n# Test plan',
    ci_config_path: 'build/pipeline.yml',
    only_allow_merge_if_pipeline_succeeds: true,
  };
  const summary = accessSummary(
    { ...initial, only_allow_merge_if_pipeline_succeeds: false },
    change,
  );
  expect(summary.rows).toHaveLength(Object.keys(change).length);
  expect(summary.rows).toContainEqual({
    label: t('management.method'),
    before: 'Merge commit',
    after: 'Fast-forward',
  });
  expect(summary.rows).toContainEqual({
    label: t('group.name'),
    before: 'App',
    after: 'Web',
  });
  expect(summary.hints).toContain(t('management.pathWarning'));
  expect(summary.published).toBe(false);
});
it('combines project and subgroup creation rules, sharing and 2FA, and lists exactly the policies silently ignored by the server', () => {
  const group = {
    ...initial,
    kind: 'groups' as const,
    project_creation_level: 'maintainer' as const,
    subgroup_creation_level: 'owner' as const,
    share_with_group_lock: true,
    require_two_factor_authentication: false,
    prevent_forking_outside_group: true,
  };
  const change = {
    project_creation_level: 'developer',
    subgroup_creation_level: 'maintainer',
    share_with_group_lock: false,
    require_two_factor_authentication: true,
    prevent_forking_outside_group: false,
  };
  const report = accessSummary(group, change);
  expect(report.rows).toHaveLength(5);
  expect(report.rows).toContainEqual({
    label: t('management.createProjects'),
    before: `${t('team.maintainer')}+`,
    after: `${t('team.developer')}+`,
  });
  expect(report.rows).toContainEqual({
    label: t('management.createSubgroups'),
    before: t('team.owner'),
    after: `${t('team.maintainer')}+`,
  });
  expect(
    unconfirmedSettings(
      {
        ...group,
        require_two_factor_authentication: true,
        share_with_group_lock: false,
        prevent_forking_outside_group: false,
      },
      change,
    ),
  ).toEqual({
    project_creation_level: 'developer',
    subgroup_creation_level: 'maintainer',
  });
});
it.each([...accessChecks, ...automationChecks, ...projectChecks])(
  'previews and checks both values of %s',
  (key) => {
    for (const enabled of [true, false]) {
      const resource = { ...initial, [key]: enabled };
      const change = { [key]: !enabled };
      const report = accessSummary(resource, change);
      expect(report.rows).toEqual([
        {
          label: t(`management.${key}`),
          before: t(enabled ? 'protection.yes' : 'protection.no'),
          after: t(enabled ? 'protection.no' : 'protection.yes'),
        },
      ]);
      expect(unconfirmedSettings(resource, change)).toEqual(change);
      expect(unconfirmedSettings({ ...resource, ...change }, change)).toEqual(
        {},
      );
      expect(unconfirmedSettings(initial, change)).toEqual(change);
    }
  },
);
it('only warns about new exposure to a fork and protected CI when enabling it', () => {
  const change = {
    ci_allow_fork_pipelines_to_run_in_parent_project: true,
    protect_merge_request_pipelines: true,
  };
  const disabled = {
    ci_allow_fork_pipelines_to_run_in_parent_project: false,
    protect_merge_request_pipelines: false,
  };
  expect(accessSummary({ ...initial, ...disabled }, change).hints).toEqual([
    t('management.forkPipelinesRisk'),
    t('management.protectedPipelinesRisk'),
  ]);
  expect(accessSummary({ ...initial, ...change }, disabled).hints).toEqual([]);
});
it('shows the server default for a cleared train limit and recognizes a cleared CI path', () => {
  const resource = {
    ...initial,
    max_pipelines_per_merge_train: 6,
    merge_train_enforcement: 'allow_bypass' as const,
  };
  const change = {
    merge_train_enforcement: 'enforce_for_all_users',
    max_pipelines_per_merge_train: null,
  };
  expect(accessSummary(resource, change).rows).toContainEqual({
    label: t('management.max_pipelines_per_merge_train'),
    before: '6',
    after: t('management.serverDefault'),
  });
  expect(
    unconfirmedSettings(initial, { ...change, ci_config_path: '' }),
  ).toEqual(change);
});
