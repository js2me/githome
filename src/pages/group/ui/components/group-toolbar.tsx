import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import {
  ChevronUp,
  CodePullRequest,
  Folders,
  Magnifier,
} from '@/shared/lib/solid/icons';
import { GroupPageVM } from '../../model/vm';

export function GroupToolbar(props: { searchable: boolean }) {
  const tree = useViewModel(GroupPageVM);
  const search = tree.search;
  return (
    <header class="group-tree-toolbar">
      <h2 id="group-tree-title" class="sr-only">
        {t('group.tree')}
      </h2>
      <div
        class="group-view-switch"
        role="group"
        aria-labelledby="group-workspace-title"
      >
        <button
          type="button"
          data-group-projects
          aria-pressed={!tree.showingMergeRequests}
          onClick={() => tree.switchSection(false)}
        >
          <Folders aria-hidden="true" />
          {t('mrExtra.projects')}
        </button>
        <button
          type="button"
          data-group-mrs
          disabled={!tree.groupId}
          aria-pressed={tree.showingMergeRequests}
          onClick={() => tree.switchSection(true)}
        >
          <CodePullRequest aria-hidden="true" />
          {t('common.mergeRequests')}
        </button>
      </div>
      {props.searchable && !tree.showingMergeRequests && (
        <div class="group-tree-tools">
          <label class="glass-input group-tree-search">
            <Magnifier
              className="size-4 shrink-0 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label={t('group.search')}
              placeholder={t('group.search')}
              enterkeyhint="search"
              value={search.text}
              onInput={(e) => search.input(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.isComposing) return;
                if (e.key === 'Escape' && search.text) {
                  e.preventDefault();
                  search.input('');
                }
                if (e.key === 'ArrowDown' || e.key === 'Enter') {
                  const link = e.currentTarget
                    .closest('.group-tree-section')
                    ?.querySelector<HTMLAnchorElement>('.group-tree-link');
                  if (!link) return;
                  e.preventDefault();
                  if (
                    e.key === 'Enter' &&
                    search.enabled &&
                    !search.loading &&
                    !search.incomplete &&
                    !search.more &&
                    search.rows.length === 1
                  )
                    link.click();
                  else link.focus();
                }
              }}
            />
          </label>
          {!search.enabled && !!tree.overview?.data?.subgroups.length && (
            <button
              type="button"
              class="glass-control group-tree-collapse"
              disabled={tree.expanded.size === 0}
              onClick={tree.collapseAll}
              title={t('group.collapseAll')}
              aria-label={t('group.collapseAll')}
            >
              <ChevronUp className="size-3.5" aria-hidden="true" />
              <span>{t('group.collapseAll')}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
