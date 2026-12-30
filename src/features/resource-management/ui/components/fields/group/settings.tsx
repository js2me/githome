import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  groupProtocolOptions,
  groupRunnerOptions,
  groupWikiOptions,
  protocolLabel,
  runnerLabel,
  wikiLabel,
} from '../../../../model/features/group';
import { ResourceVM } from '../../../../model/vm';
import { GroupBranchDefaults } from './defaults';
import { GroupToggleField } from './toggle';

export function GroupSettingsFields() {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  const protocols = groupProtocolOptions(initial);
  const runners = groupRunnerOptions(initial);
  const wiki = groupWikiOptions(initial);
  return (
    <>
      <GroupBranchDefaults />
      <div
        data-settings-section="merge"
        hidden={model.section !== 'merge'}
        class="resource-stack"
      >
        <GroupToggleField name="require_sha_for_merge" />
        <GroupToggleField name="lock_require_sha_for_merge" />
      </div>
      <div
        data-settings-section="access"
        hidden={model.section !== 'access'}
        class="resource-stack"
      >
        {protocols && (
          <label class="gh-field">
            {t('groupPolicy.protocol')}
            <select
              name="enabled_git_access_protocol"
              class="gh-input"
              value={initial.enabled_git_access_protocol}
            >
              <For each={protocols}>
                {(item) => <option value={item}>{protocolLabel(item)}</option>}
              </For>
            </select>
            <span class="gh-hint">{t('groupPolicy.protocolHint')}</span>
          </label>
        )}
        {wiki && (
          <label class="gh-field">
            Wiki
            <select
              name="wiki_access_level"
              class="gh-input"
              value={initial.wiki_access_level ?? ''}
            >
              <For each={wiki}>
                {(item) => <option value={item}>{wikiLabel(item)}</option>}
              </For>
            </select>
          </label>
        )}
        {initial.require_two_factor_authentication != null && (
          <div class="grid min-w-0 gap-2 rounded-lg border border-border-subtle p-3">
            <GroupToggleField name="require_two_factor_authentication" />
            {initial.two_factor_grace_period != null && (
              <label class="gh-field resource-feature-level">
                {t('groupPolicy.grace')}
                <input
                  class="gh-input"
                  type="text"
                  inputmode="numeric"
                  name="two_factor_grace_period"
                  value={String(initial.two_factor_grace_period)}
                />
              </label>
            )}
            {initial.require_two_factor_authentication_from_ancestor && (
              <p class="gh-hint">{t('groupPolicy.factorInherited')}</p>
            )}
            <p class="gh-hint">{t('groupPolicy.factorEffect')}</p>
          </div>
        )}
        <GroupToggleField name="membership_lock" />
        <GroupToggleField name="prevent_sharing_groups_outside_hierarchy" />
        <GroupToggleField name="show_diff_preview_in_email" />
      </div>
      {runners && (
        <label
          data-settings-section="automation"
          hidden={model.section !== 'automation'}
          class="gh-field"
        >
          {t('groupPolicy.runners')}
          <select
            name="shared_runners_setting"
            class="gh-input"
            value={initial.shared_runners_setting}
          >
            <For each={runners}>
              {(item) => <option value={item}>{runnerLabel(item)}</option>}
            </For>
          </select>
        </label>
      )}
    </>
  );
}
