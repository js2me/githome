import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  accessFields,
  accessLabels,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../../model/vm';
import { formatGrants } from '../../model/preview';

export function GroupRuleRow(props: { rule: Rule }) {
  const editor = useViewModel(ResourceVM).groupRules!;
  const rule = props.rule;
  const editable = editor.editable(rule);
  return (
    <article class="group-protection-row" data-group-rule={rule.name}>
      <header class="flex items-center gap-1">
        <code class="me-auto min-w-0 font-semibold text-sm">{rule.name}</code>
        <Show when={editable}>
          <button
            type="button"
            class="gh-btn gh-btn-quiet gh-btn-icon gh-btn-sm"
            aria-label={`${t('review.edit')} · ${rule.name}`}
            title={t('review.edit')}
            data-edit-group-rule
            onClick={() => editor.edit(rule)}
          >
            <Pencil aria-hidden="true" />
          </button>
          <button
            type="button"
            class="gh-btn gh-btn-quiet gh-btn-icon gh-btn-sm text-danger-fg"
            aria-label={`${t('protection.delete')} · ${rule.name}`}
            title={t('protection.delete')}
            data-delete-group-rule
            onClick={() => editor.propose(rule)}
          >
            <TrashBin aria-hidden="true" />
          </button>
        </Show>
      </header>
      <dl class="group-protection-permissions">
        <For each={accessFields}>
          {(field) => (
            <Show when={rule[field] !== undefined}>
              <div>
                <dt class="gh-hint">{t(accessLabels[field])}</dt>
                <dd>{formatGrants(rule[field], editor.roles)}</dd>
              </div>
            </Show>
          )}
        </For>
      </dl>
      <Show when={rule.allow_force_push || rule.code_owner_approval_required}>
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {rule.allow_force_push && (
            <span class="text-danger-fg">{t('protection.forceOn')}</span>
          )}
          {rule.code_owner_approval_required && (
            <span class="text-brand-ink">{t('protection.ownersOn')}</span>
          )}
        </div>
      </Show>
      <Show when={!editable}>
        <p class="gh-hint">{t('groupRules.unknown')}</p>
      </Show>
    </article>
  );
}
