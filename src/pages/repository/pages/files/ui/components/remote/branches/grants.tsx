import { For, Show } from 'solid-js';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  accessFields,
  accessLabels,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { describeGrant } from '../../../../model/remote/safety/protection';

export function BranchGrants(props: { rule: Rule }) {
  return (
    <dl class="mt-3 grid min-w-0 gap-2 text-[13px]">
      <For each={accessFields}>
        {(field) => (
          <Show when={props.rule[field]}>
            {(levels) => (
              <div class="flex flex-wrap items-baseline justify-between gap-x-3">
                <dt class="text-fg-muted">{t(accessLabels[field])}</dt>
                <dd class="wrap-anywhere min-w-0 font-medium">
                  <bdi>
                    {levels().length
                      ? levels().map(describeGrant).join(', ')
                      : t(
                          field === 'unprotect_access_levels'
                            ? 'protection.implicit'
                            : 'protection.unset',
                        )}
                  </bdi>
                </dd>
              </div>
            )}
          </Show>
        )}
      </For>
      {props.rule.code_owner_approval_required && (
        <dt>{t('protection.ownersOn')}</dt>
      )}
      {props.rule.allow_force_push && <dt>{t('protection.forceOn')}</dt>}
    </dl>
  );
}
