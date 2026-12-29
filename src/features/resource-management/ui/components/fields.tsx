import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import type { Operation } from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { extraChecks, projectChecks, templates } from '../../model/fields';
import { ResourceVM } from '../../model/vm';
import { DestinationPicker } from './destination';

const control = 'glass-input min-w-0 w-full rounded-lg px-3 py-2';

export function ResourceFields(props: { action: Operation }) {
  const model = useViewModel(ResourceVM);
  const action = props.action;
  const initial =
    action === 'edit' || action === 'fork' ? model.resource : undefined;
  const group =
    action === 'createGroup' ||
    action === 'openGroup' ||
    ((action === 'edit' || action === 'transfer') &&
      model.resource?.kind === 'groups');
  const [readme, setReadme] = createSignal(true);
  return (
    <>
      <Show
        when={[
          'createGroup',
          'createProject',
          'fork',
          'transfer',
          'openGroup',
        ].includes(action)}
      >
        <DestinationPicker group={group} />
      </Show>
      <Show
        when={['createGroup', 'createProject', 'fork', 'edit'].includes(action)}
      >
        <div class="grid gap-2 sm:grid-cols-2">
          <label class="grid gap-1">
            {t('group.name')}
            <input
              required
              name="name"
              class={control}
              value={initial?.name ?? ''}
            />
          </label>
          <label class="grid gap-1">
            {t('group.path')}
            <input
              required
              name="path"
              class={control}
              value={initial?.path ?? ''}
            />
          </label>
        </div>
        <label class="grid gap-1">
          {t('group.description')}
          <textarea
            rows={2}
            name="description"
            class={control}
            value={initial?.description ?? ''}
          />
        </label>
        <label class="grid gap-1">
          {t('group.visibility')}
          <select
            name="visibility"
            class={control}
            value={initial?.visibility ?? 'private'}
          >
            <option value="private">{t('group.visibilityPrivate')}</option>
            <option value="internal">{t('group.visibilityInternal')}</option>
            <option value="public">{t('group.visibilityPublic')}</option>
          </select>
        </label>
        {action === 'fork' && (
          <label class="grid gap-1">
            {t('management.branches')}
            <input name="branches" class={control} />
          </label>
        )}
        {action === 'createProject' && (
          <label>
            <input
              type="checkbox"
              name="readme"
              checked={readme()}
              onChange={(event) => setReadme(event.currentTarget.checked)}
            />{' '}
            {t('management.readme')}
          </label>
        )}
        {(action === 'edit' || (action === 'createProject' && readme())) && (
          <label class="grid gap-1">
            {t('analytics.defaultBranch')}
            <input
              name="default_branch"
              class={control}
              value={initial?.default_branch ?? ''}
            />
          </label>
        )}
        <Show when={action === 'edit' && initial}>
          {initial?.topics && (
            <label class="grid gap-1">
              {t('management.topics')}
              <input
                name="topics"
                class={control}
                value={initial.topics.join(', ')}
              />
            </label>
          )}
          {initial?.merge_method && (
            <label class="grid gap-1">
              {t('management.method')}
              <select
                class={control}
                name="merge_method"
                value={initial.merge_method}
              >
                <option value="merge">Merge commit</option>
                <option value="rebase_merge">Merge commit · semi-linear</option>
                <option value="ff">Fast-forward</option>
              </select>
            </label>
          )}
          {initial?.squash_option && (
            <label class="grid gap-1">
              {t('management.squash')}
              <select
                class={control}
                name="squash_option"
                value={initial.squash_option}
              >
                <For
                  each={
                    ['never', 'default_off', 'default_on', 'always'] as const
                  }
                >
                  {(option) => (
                    <option value={option}>{t(`management.${option}`)}</option>
                  )}
                </For>
              </select>
            </label>
          )}
          <For each={projectChecks}>
            {(field) =>
              initial?.[field] != null && (
                <label>
                  <input
                    type="checkbox"
                    name={field}
                    checked={initial[field]}
                  />{' '}
                  {t(`management.${field}`)}
                </label>
              )
            }
          </For>
          {initial?.project_creation_level && (
            <label class="grid gap-1">
              {t('management.createProjects')}
              <select
                class={control}
                name="project_creation_level"
                value={initial.project_creation_level}
              >
                <option value="developer">{t('team.developer')}+</option>
                <option value="maintainer">{t('team.maintainer')}+</option>
                <option value="noone">{t('management.nobody')}</option>
              </select>
            </label>
          )}
          {initial?.subgroup_creation_level && (
            <label class="grid gap-1">
              {t('management.createSubgroups')}
              <select
                class={control}
                name="subgroup_creation_level"
                value={initial.subgroup_creation_level}
              >
                <option value="maintainer">{t('team.maintainer')}+</option>
                <option value="owner">{t('team.owner')}</option>
              </select>
            </label>
          )}
          <Show
            when={
              initial &&
              [...extraChecks, ...templates].some((key) => key in initial)
            }
          >
            <details class="grid gap-2">
              <summary class="cursor-pointer font-medium">
                {t('management.advanced')}
              </summary>
              <div class="mt-3 grid gap-2">
                <For each={extraChecks}>
                  {(key) =>
                    initial?.[key] != null && (
                      <label>
                        <input
                          name={key}
                          type="checkbox"
                          checked={initial[key]}
                        />{' '}
                        {t(`management.${key}`)}
                      </label>
                    )
                  }
                </For>
                <For each={templates}>
                  {(key) =>
                    initial &&
                    key in initial && (
                      <label class="grid gap-1">
                        {t(`management.${key}`)}
                        <textarea
                          name={key}
                          class={control}
                          value={initial[key] ?? ''}
                          rows={key === 'ci_config_path' ? 1 : 3}
                        />
                      </label>
                    )
                  }
                </For>
              </div>
            </details>
          </Show>
        </Show>
      </Show>
    </>
  );
}
