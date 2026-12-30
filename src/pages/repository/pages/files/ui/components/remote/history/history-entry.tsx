import { useViewModel } from 'mobx-view-model-solid';
import { getLocale, t } from '@/shared/lib/i18n';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';
import { CodeCommit, FolderOpen } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { FilesPageVM } from '../../../../model/vm';

export function HistoryEntry(props: { commit: RepositoryCommit }) {
  const model = useViewModel(FilesPageVM);
  const { commit } = props;
  const short = commit.short_id || commit.id.slice(0, 8);
  const detail = () => model.commitLinks?.commit(commit.id);
  return (
    <li class="repository-history-entry" data-history-entry={commit.id}>
      <CodeCommit className="repository-history-mark" aria-hidden="true" />
      <div class="min-w-0">
        <Link
          className="wrap-anywhere font-semibold hover:underline"
          href={detail()}
          onClick={model.operations.openHistoryEntry}
        >
          {commit.title || short}
        </Link>
        <div class="mt-1 flex flex-wrap gap-x-2 text-fg-muted text-xs">
          <span class="wrap-anywhere">{commit.author_name}</span>
          {commit.committed_date && (
            <time dateTime={commit.committed_date}>
              {new Date(commit.committed_date).toLocaleString(getLocale(), {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
          )}
        </div>
      </div>
      <div class="repository-history-buttons">
        <Link
          className="font-mono text-fg-link text-xs hover:underline"
          href={detail()}
          title={commit.id}
          onClick={model.operations.openHistoryEntry}
        >
          {short}
        </Link>
        <CopyButton
          className="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
          value={commit.id}
          label={t('environments.copySha')}
          iconOnly
        />
        <Link
          className="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
          href={model.commitLinks?.commitFiles(commit.id)}
          onClick={model.operations.openHistoryEntry}
          title={t('commits.browse')}
          aria-label={`${t('commits.browse')} · ${short}`}
        >
          <FolderOpen aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}
