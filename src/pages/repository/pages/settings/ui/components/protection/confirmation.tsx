import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  accessFields,
  accessLabels,
  sameLevels,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { SettingsVM } from '../../../model/vm';

import { Impact } from './impact';

const labels = {
  ...accessLabels,
  allow_force_push: 'protection.force',
  code_owner_approval_required: 'protection.owners',
} as const;
const fields = [
  ...accessFields,
  'allow_force_push',
  'code_owner_approval_required',
] as const;
type Field = (typeof fields)[number];

export function Confirmation() {
  const model = useViewModel(SettingsVM);
  const display = (rule: Rule, field: Field) => {
    const value = rule[field];
    if (typeof value === 'boolean')
      return t(value ? 'protection.yes' : 'protection.no');
    if (!value?.length)
      return t(
        field === 'unprotect_access_levels'
          ? 'protection.implicit'
          : 'protection.unset',
      );
    return value.map(model.describe).join(', ');
  };
  return (
    <Show when={model.pending} keyed>
      {({ original, draft, review }) => {
        const name = (draft ?? original)!.name;
        const changed = fields.filter((field) => {
          if (!draft || draft[field] === undefined) return false;
          if (!original) return true;
          if (
            field === 'allow_force_push' ||
            field === 'code_owner_approval_required'
          )
            return draft[field] !== original[field];
          return !sameLevels(draft[field], original[field]);
        });
        return (
          <ConfirmDialog
            title={t(draft ? 'protection.review' : 'protection.delete')}
            confirmLabel={t(draft ? 'protection.apply' : 'protection.delete')}
            blocked={model.busy}
            danger={!draft}
            onCancel={model.dismiss}
            onConfirm={model.confirm}
            className="protection-confirm"
          >
            <p class="gh-hint">{model.project?.path_with_namespace}</p>
            <p class="mt-1 font-mono font-semibold">
              <bdi>{name}</bdi>
            </p>
            <Impact review={review} />
            {draft ? (
              <dl class="mt-4 grid gap-3">
                <For each={changed}>
                  {(field) => (
                    <div class="grid gap-1 border-[var(--glass-border)] border-t pt-2">
                      <dt class="font-medium">{t(labels[field])}</dt>
                      {original && (
                        <dd class="text-fg-muted text-xs">
                          {t('protection.before')} ·{' '}
                          <bdi>{display(original, field)}</bdi>
                        </dd>
                      )}
                      <dd class="text-fg-default text-sm">
                        {original && <>{t('protection.after')} · </>}
                        <bdi>{display(draft, field)}</bdi>
                      </dd>
                    </div>
                  )}
                </For>
              </dl>
            ) : (
              <p class="mt-2">{t('protection.confirm', { name })}</p>
            )}
          </ConfirmDialog>
        );
      }}
    </Show>
  );
}
