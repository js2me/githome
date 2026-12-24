import { useViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronRight } from '@/shared/lib/solid/icons';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { Link } from '@/shared/ui/route-link/ui';
import type { LayoutVM } from '../../../model/vm';

const crumbClass = 'min-w-0 truncate rounded-md px-1.5 py-1';
const linkClass = `${crumbClass} hover:bg-[var(--glass-hover)]`;
export const AppBreadcrumbs = () => {
  const model = useViewModel<LayoutVM>();

  const groupPath = () => model.globals.routes.group.params?.groupPath;

  const projectParts = createMemo(
    () => model.repositoryBreadcrumb?.path_with_namespace.split('/') ?? [],
  );
  const projectSlug = () => projectParts().at(-1);
  const groups = createMemo(() => {
    const path = groupPath();
    return path ? path.split('/') : projectParts().slice(0, -1);
  });
  return (
    <>
      {(() => {
        if (!model.repositoryBreadcrumb && !groupPath()) return null;
        return (
          <nav
            aria-label={
              model.repositoryBreadcrumb
                ? t('navigation.projectPath')
                : t('navigation.groupPath')
            }
            class="workbench-breadcrumbs"
          >
            {groups().map((name, i) => {
              const path = groups()
                .slice(0, i + 1)
                .join('/');
              const current =
                !model.repositoryBreadcrumb && i === groups().length - 1;
              return (
                <>
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {model.repositoryBreadcrumb?.namespace?.kind === 'user' ? (
                    <GitlabUserPopover
                      className={linkClass}
                      user={{
                        username: name,
                      }}
                      title={path}
                    >
                      {name}
                    </GitlabUserPopover>
                  ) : current ? (
                    <span
                      aria-current={current ? 'page' : undefined}
                      class={crumbClass}
                      title={path}
                    >
                      {name}
                    </span>
                  ) : (
                    <Link
                      className={linkClass}
                      href={model.globals.routes.group.createUrl({
                        groupPath: path,
                      })}
                      title={path}
                    >
                      {name}
                    </Link>
                  )}
                </>
              );
            })}
            {model.repositoryBreadcrumb && (
              <>
                {groups().length > 0 && <span aria-hidden="true">/</span>}
                <button
                  type="button"
                  title={model.repositoryBreadcrumb.path_with_namespace}
                  aria-current={model.currentSection ? undefined : 'page'}
                  data-workspace-href={model.sectionHref(
                    model.globals.routes.repository,
                  )}
                  onClick={model.openRepository}
                  class={`flex cursor-pointer items-center gap-1.5 ${linkClass}`}
                >
                  <ProjectAvatar
                    className="size-3.5 shrink-0 rounded-sm"
                    id={model.repositoryBreadcrumb.id}
                    avatarUrl={model.repositoryBreadcrumb.avatar_url}
                    name={model.repositoryBreadcrumb.name}
                  />
                  <span class="truncate">
                    {projectSlug() || model.repositoryBreadcrumb.name}
                  </span>
                </button>
              </>
            )}
            {model.currentSection && (
              <>
                <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                <Link
                  href={model.currentSection.href}
                  onClick={(event) => {
                    event.preventDefault();
                    model.currentSection!.open();
                  }}
                  className="shrink-0 cursor-pointer rounded-md px-1.5 py-1 text-fg-default hover:bg-[var(--glass-hover)]"
                >
                  {model.currentSection.label}
                </Link>
              </>
            )}
            {model.showMergeRequestBreadcrumb && (
              <>
                <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                <span
                  aria-current="page"
                  class="font-mono font-semibold text-xs"
                >
                  !{model.mergeRequestIid}
                </span>
              </>
            )}
          </nav>
        );
      })()}
    </>
  );
};
