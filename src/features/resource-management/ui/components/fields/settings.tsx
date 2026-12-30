import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  accessChecks,
  automationChecks,
  projectChecks,
  templates,
} from '../../../model/fields';
import { ResourceVM } from '../../../model/vm';
import { ResourceFields } from './fields';

const sections = [
  ['merge', projectChecks],
  ['access', accessChecks],
  ['automation', automationChecks],
] as const;

export function SettingsFields() {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  return (
    <div class="resource-stack">
      <div class="resource-stack" hidden={model.section !== 'edit'}>
        <ResourceFields action="edit" />
      </div>
      <div class="resource-stack" hidden={model.section !== 'merge'}>
        {initial.merge_method && (
          <label class="gh-field">
            {t('management.method')}
            <select
              class="gh-input"
              name="merge_method"
              value={initial.merge_method}
            >
              <option value="merge">Merge commit</option>
              <option value="rebase_merge">Merge commit · semi-linear</option>
              <option value="ff">Fast-forward</option>
            </select>
          </label>
        )}
        {initial.squash_option && (
          <label class="gh-field">
            {t('management.squash')}
            <select
              class="gh-input"
              name="squash_option"
              value={initial.squash_option}
            >
              <For
                each={['never', 'default_off', 'default_on', 'always'] as const}
              >
                {(option) => (
                  <option value={option}>{t(`management.${option}`)}</option>
                )}
              </For>
            </select>
          </label>
        )}
      </div>
      <div class="resource-stack" hidden={model.section !== 'access'}>
        {initial.project_creation_level && (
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
            </select>
          </label>
        )}
        {initial.subgroup_creation_level && (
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
        <label class="gh-field" hidden={model.section !== 'automation'}>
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
          <div class="resource-stack" hidden={model.section !== section}>
            <For each={keys}>
              {(key) =>
                initial[key] != null && (
                  <label class="resource-check">
                    <input name={key} type="checkbox" checked={initial[key]} />
                    {t(`management.${key}`)}
                  </label>
                )
              }
            </For>
          </div>
        )}
      </For>
      <div class="resource-stack" hidden={model.section !== 'templates'}>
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
