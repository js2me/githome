import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { projectResourceLinks } from '@/features/workspace-navigation/model/links/project-resource';
import type { ProjectRef } from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { getLocale } from '@/shared/lib/i18n';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';
import { CodeCommit } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { FilesPageVM } from '../../../../model/vm';

export const Commits = (props: {
  items: RepositoryCommit[];
  project?: ProjectRef;
}) => {
  const model = useViewModel(FilesPageVM);
  const links = () =>
    props.project && model.connection
      ? projectResourceLinks(model.globals, {
          connection: model.connection,
          projectId: props.project.id,
          projectPath: props.project.fullPath,
        })
      : model.commitLinks;
  return (
    <div class="repository-remote-commits">
      <For each={props.items}>
        {(commit) => (
          <Link
            href={links()?.commit(commit.id)}
            onClick={model.operations.close}
          >
            <CodeCommit className="shrink-0 text-fg-muted" aria-hidden="true" />
            <span class="grid min-w-0 flex-1 gap-1">
              <span class="wrap-anywhere font-medium">{commit.title}</span>
              <span class="gh-hint">
                {commit.author_name}
                {commit.committed_date && (
                  <time dateTime={commit.committed_date}>
                    {' '}
                    ·{' '}
                    {new Date(commit.committed_date).toLocaleString(
                      getLocale(),
                      { dateStyle: 'medium', timeStyle: 'short' },
                    )}
                  </time>
                )}
              </span>
            </span>
            <code title={commit.id} class="text-fg-link text-xs">
              {commit.short_id}
            </code>
          </Link>
        )}
      </For>
    </div>
  );
};
