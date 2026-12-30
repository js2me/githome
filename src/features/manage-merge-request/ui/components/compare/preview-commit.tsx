import type { GitLabCommitDC } from '@/shared/api/gitlab/data-contracts';
import { getLocale } from '@/shared/lib/i18n';
import { ChevronRight } from '@/shared/lib/solid/icons';

export function PreviewCommit(props: { commit: GitLabCommitDC }) {
  const { commit } = props;
  const date = commit.committed_date || commit.created_at;
  const message = commit.message?.trim() ?? '';
  const title = commit.title || message.split('\n', 1)[0] || commit.id;
  const body = message.startsWith(title)
    ? message.slice(title.length).trim()
    : message;
  return (
    <li class="mr-compare-commit">
      <details>
        <summary>
          <ChevronRight aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="block font-medium">{title}</span>
            <span class="gh-hint">
              {commit.author_name}
              {date && (
                <time dateTime={date}>
                  {commit.author_name && ' · '}
                  {new Date(date).toLocaleString(getLocale(), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              )}
            </span>
          </span>
          <code title={commit.id}>
            {commit.short_id || commit.id.slice(0, 8)}
          </code>
        </summary>
        <div class="mr-compare-message">
          {body && (
            <p class="mb-1 whitespace-pre-wrap text-fg-default">{body}</p>
          )}
          <code class="select-all">{commit.id}</code>
        </div>
      </details>
    </li>
  );
}
