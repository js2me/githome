import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import type { GitLabVisibility } from '@/shared/api/gitlab/data-contracts';
import type { Operation } from '@/shared/api/gitlab/endpoints/projects/management';
import { knownTopics } from '@/shared/api/gitlab/endpoints/projects/topics/names';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { ProjectTopics } from '../../../topics/ui';
import { DestinationPicker } from './destination';
import { NamePath } from './name-path';

export function ResourceFields(props: { action: Operation }) {
  const model = useViewModel(ResourceVM);
  const action = props.action;
  const initial =
    action === 'edit' || action === 'fork' ? model.resource : undefined;
  const group =
    action === 'createGroup' ||
    ((action === 'edit' || action === 'transfer') &&
      model.resource?.kind === 'groups');
  const [readme, setReadme] = createSignal(true);
  return (
    <>
      <Show
        when={['createGroup', 'createProject', 'fork', 'edit'].includes(action)}
      >
        <NamePath existing={!!initial} />
      </Show>
      <Show
        when={['createGroup', 'createProject', 'fork', 'transfer'].includes(
          action,
        )}
      >
        <DestinationPicker group={group} />
      </Show>
      <Show
        when={['createGroup', 'createProject', 'fork', 'edit'].includes(action)}
      >
        <label class="gh-field">
          {t('group.description')}
          <textarea
            rows={2}
            name="description"
            class="gh-input"
            value={initial?.description ?? ''}
          />
        </label>
        <div class="resource-pair">
          <label class="gh-field">
            {t('group.visibility')}
            <select
              name="visibility"
              class="gh-input"
              disabled={action === 'edit' && model.access.visibility === false}
              value={initial?.visibility ?? 'private'}
              onChange={(event) => {
                if (action === 'edit')
                  model.featureDraft?.setVisibility(
                    event.currentTarget.value as GitLabVisibility,
                  );
              }}
            >
              <option value="private">{t('group.visibilityPrivate')}</option>
              <option value="internal">{t('group.visibilityInternal')}</option>
              <option value="public">{t('group.visibilityPublic')}</option>
            </select>
          </label>
          <Show when={action === 'edit' && !group}>
            <label class="gh-field">
              {t('analytics.defaultBranch')}
              <input
                name="default_branch"
                class="gh-input"
                value={initial?.default_branch ?? ''}
              />
            </label>
          </Show>
          {action === 'fork' && (
            <label class="gh-field">
              {t('management.branches')}
              <input
                name="branches"
                class="gh-input"
                spellcheck={false}
                autocomplete="off"
                autocapitalize="off"
                placeholder={t('forks.allBranches')}
              />
            </label>
          )}
        </div>
        {action === 'fork' && (
          <label class="gh-field">
            {t('forks.default')}
            <select name="mr_default_target_self" class="gh-input">
              <option value="">{t('management.serverDefault')}</option>
              <option value="true">{t('forks.self')}</option>
              <option value="false">{t('forks.upstream')}</option>
            </select>
            <span class="gh-hint">{t('forks.defaultHint')}</span>
          </label>
        )}
        {action === 'createProject' && (
          <div class="resource-pair resource-readme">
            <label class="resource-check">
              <input
                type="checkbox"
                name="readme"
                checked={readme()}
                onChange={(event) => setReadme(event.currentTarget.checked)}
              />
              {t('management.readme')}
            </label>
            <label class="gh-field">
              {t('analytics.defaultBranch')}
              <input
                name="default_branch"
                class="gh-input"
                disabled={!readme()}
                placeholder={t('management.serverDefault')}
              />
            </label>
          </div>
        )}
        {(action === 'createProject' ||
          (action === 'edit' &&
            !group &&
            model.access.edit === true &&
            knownTopics(initial?.topics))) && (
          <ProjectTopics
            connection={model.payload.connection}
            initial={initial?.topics ?? []}
          />
        )}
      </Show>
    </>
  );
}
