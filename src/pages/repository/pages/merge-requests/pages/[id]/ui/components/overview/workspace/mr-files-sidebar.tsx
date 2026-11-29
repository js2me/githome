import { CodeCommits, Files } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { DiffVersionPicker } from '../../changes/diff-version-picker';
import { MrCommitList } from './mr-commit-list';
import { MrFilesResizer } from './mr-files-resizer';

export const MrFilesSidebar = observer(
  ({ model, tree }: { model: MergeRequestDetailVM; tree: ReactNode }) => {
    const detail = model.parentViewModel.mrInfo.detailView;
    if (!detail) return null;

    const { commits, mobileFilesOpen } = model;
    const { selected, selectedId } = commits;
    const count = selectedId ? commits.changes.length : detail.changes.length;

    return (
      <aside className="mr-files-sidebar" aria-label={t('common.files')}>
        <button
          type="button"
          className="mr-mobile-files"
          aria-expanded={mobileFilesOpen}
          onClick={model.toggleMobileFiles}
        >
          <Files className="size-4" aria-hidden />
          {t('common.files')}
          <span className="text-fg-muted">{count}</span>
        </button>
        <div
          id="mr-files-pane"
          className="mr-files-inner"
          data-mobile-open={mobileFilesOpen}
        >
          <div className="mr-files-filters">
            <DiffVersionPicker
              versions={detail.diffVersions}
              selectedVersionId={detail.selectedDiffVersionId}
              onSelectVersion={model.selectVersion}
            />
            <details
              ref={model.commitPicker}
              className="mr-commit-picker"
              onToggle={(event) => {
                if (event.currentTarget.open) commits.load();
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }}
            >
              <summary className="glass-control rounded-md px-2 py-0.5 text-xs">
                <CodeCommits className="size-3.5 shrink-0" aria-hidden />
                {selected?.short_id ??
                  selectedId?.slice(0, 8) ??
                  t('workbench.commits')}
              </summary>
              <div className="glass-overlay mr-commit-menu">
                <button
                  type="button"
                  className="mr-commit-row"
                  aria-current={selectedId === null ? 'true' : undefined}
                  onClick={() => model.selectCommit(null)}
                >
                  {t('workbench.allChanges')}
                </button>
                <MrCommitList model={commits} onSelect={model.selectCommit} />
              </div>
            </details>
          </div>
          {tree}
        </div>
        <MrFilesResizer pane={model.filesPane} />
      </aside>
    );
  },
);
