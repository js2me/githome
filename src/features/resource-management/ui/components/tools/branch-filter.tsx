import { createSignal } from 'solid-js';
import { t } from '@/shared/lib/i18n';

export function MirrorBranchFilter(props: {
  protected?: boolean | null;
  pattern?: string | null;
}) {
  const filter = props.pattern
    ? 'pattern'
    : props.protected
      ? 'protected'
      : 'all';
  const [pattern, setPattern] = createSignal(filter === 'pattern');
  return (
    <div class="grid min-w-0 gap-2">
      <label class="gh-field">
        {t('management.branchFilter')}
        <select
          name="filter"
          class="gh-input"
          value={filter}
          onChange={(event) =>
            setPattern(event.currentTarget.value === 'pattern')
          }
        >
          <option value="all">{t('management.allBranches')}</option>
          <option value="protected">
            {t('management.only_protected_branches')}
          </option>
          <option value="pattern">{t('management.regex')}</option>
        </select>
      </label>
      <input
        name="pattern"
        class="gh-input font-mono"
        disabled={!pattern()}
        hidden={!pattern()}
        value={props.pattern ?? ''}
        placeholder="^(main|release/.*)$"
        aria-label={t('management.regex')}
      />
    </div>
  );
}
