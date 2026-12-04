import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { Fragment } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { repositoryLinkClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';

const segmentClass = 'min-w-0 truncate rounded-sm px-0.5 text-xs';
const linkClass = cn(
  segmentClass,
  'hover:text-fg-default hover:underline underline-offset-2',
);

export const MrProjectPath = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const { projectPath } = model.markdownScope;
    if (!projectPath) return null;

    const {
      globals: { routes },
      project,
      projectId,
    } = model.parentViewModel;
    const groups = projectPath.split('/');
    const name = groups.pop();
    const isPersonal = project?.namespace?.kind === 'user';

    return (
      <nav
        aria-label={t('navigation.projectPath')}
        className="flex min-w-0 items-center gap-1.5"
      >
        {groups.length > 0 && (
          <div className="flex min-w-0 items-center gap-1">
            {groups.map((group, i) => {
              const groupPath = groups.slice(0, i + 1).join('/');
              return (
                <Fragment key={groupPath}>
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {isPersonal ? (
                    <span className={segmentClass} title={groupPath}>
                      {group}
                    </span>
                  ) : (
                    <Link
                      className={linkClass}
                      href={routes.group.createUrl({ groupPath }, null, {
                        mergeQuery: false,
                      })}
                      title={groupPath}
                    >
                      {group}
                    </Link>
                  )}
                </Fragment>
              );
            })}
          </div>
        )}
        {groups.length > 0 && <span aria-hidden="true">/</span>}
        {projectId !== null ? (
          <Link
            className={repositoryLinkClass}
            href={routes.mergeRequests.createUrl({ projectId }, null, {
              mergeQuery: false,
            })}
            title={projectPath}
          >
            {name}
          </Link>
        ) : (
          <span className={segmentClass} title={projectPath}>
            {name}
          </span>
        )}
      </nav>
    );
  },
);
