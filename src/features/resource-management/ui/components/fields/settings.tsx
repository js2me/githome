import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { supportsChoice } from '@/shared/api/gitlab/endpoints/projects/edits/options';
import { t } from '@/shared/lib/i18n';
import {
  accessChecks,
  automationChecks,
  templates,
} from '../../../model/features/fields';
import { sectionLabel } from '../../../model/navigation/items';
import { ResourceVM } from '../../../model/vm';
import { FeatureAccess } from './feature-access';
import { ResourceFields } from './fields';
import { GroupSettingsFields } from './group/settings';
import { MergeSettings } from './pipelines/merge';
import { SettingToggle } from './pipelines/toggle';

const sections = [
  ['access', accessChecks],
  ['automation', automationChecks],
] as const;

export function SettingsFields() {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  return (
    <div class="resource-stack">
      <h3 class="hidden font-semibold text-[15px] min-[681px]:block">
        {sectionLabel(model.section)}
      </h3>
      <div
        class="resource-stack"
        data-settings-section="edit"
        hidden={model.section !== 'edit'}
      >
        <ResourceFields action="edit" />
      </div>
      {initial.kind === 'groups' && <GroupSettingsFields />}
      <MergeSettings />
      <div
        class="resource-stack"
        data-settings-section="access"
        hidden={model.section !== 'access'}
      >
        {model.featureDraft && <FeatureAccess />}
        {supportsChoice(initial, 'project_creation_level') && (
          <label class="gh-field">
            {t('management.createProjects')}
            <select
              class="gh-input"
              name="project_creation_level"
              value={initial.project_creation_level}
            >
              <option value="developer">{t('team.developer')}+</option>
              <option value="maintainer">{t('team.maintainer')}+</option>
              <option value="noone">{t('management.nobody')}</option>
              {initial.project_creation_level === 'administrator' && (
                <option value="administrator">
                  {t('management.administrator')}
                </option>
              )}
            </select>
          </label>
        )}
        {supportsChoice(initial, 'subgroup_creation_level') && (
          <label class="gh-field">
            {t('management.createSubgroups')}
            <select
              class="gh-input"
              name="subgroup_creation_level"
              value={initial.subgroup_creation_level}
            >
              <option value="maintainer">{t('team.maintainer')}+</option>
              <option value="owner">{t('team.owner')}</option>
            </select>
          </label>
        )}
      </div>
      {'ci_config_path' in initial && (
        <label
          class="gh-field"
          data-settings-section="automation"
          hidden={model.section !== 'automation'}
        >
          {t('management.ci_config_path')}
          <input
            class="gh-input"
            name="ci_config_path"
            value={initial.ci_config_path ?? ''}
            placeholder=".gitlab-ci.yml"
          />
        </label>
      )}
      <For each={sections}>
        {([section, keys]) => (
          <div
            class="resource-stack"
            data-settings-section={section}
            hidden={model.section !== section}
          >
            <For each={keys}>
              {(key) => (
                <SettingToggle
                  name={key}
                  hint={
                    key === 'ci_allow_fork_pipelines_to_run_in_parent_project'
                      ? t('management.forkPipelinesRisk')
                      : key === 'protect_merge_request_pipelines'
                        ? t('management.protectedPipelinesRisk')
                        : key === 'ci_skip_branch_pipelines_for_mrs'
                          ? t('management.skipBranchPipelinesHint')
                          : undefined
                  }
                />
              )}
            </For>
          </div>
        )}
      </For>
      <div
        class="resource-stack"
        data-settings-section="templates"
        hidden={model.section !== 'templates'}
      >
        <For each={templates}>
          {(key) =>
            key in initial && (
              <label class="gh-field">
                {t(`management.${key}`)}
                <textarea
                  name={key}
                  class="gh-input"
                  value={initial[key] ?? ''}
                  rows={key === 'issue_branch_template' ? 1 : 3}
                />
              </label>
            )
          }
        </For>
      </div>
    </div>
  );
}
