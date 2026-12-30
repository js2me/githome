import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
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

  const group = model.globals.routes.group;

  const projectParts = createMemo(
    () => model.repositoryBreadcrumb?.path_with_namespace.split('/') ?? [],
  );
  const groups = createMemo(() => {
    const path = group.params?.groupPath;
    return path ? path.split('/') : projectParts().slice(0, -1);
  });
  return (
    <>
      {(model.repositoryBreadcrumb || group.params?.groupPath) && (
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
          <Show when={model.repositoryBreadcrumb} keyed>
            {(project) => (
              <>
                {groups().length > 0 && <span aria-hidden="true">/</span>}
                <button
                  type="button"
                  title={project.path_with_namespace}
                  aria-current={model.currentSection ? undefined : 'page'}
                  data-workspace-href={model.sectionHref(
                    model.globals.routes.repository,
                  )}
                  onClick={model.openRepository}
                  class={`flex cursor-pointer items-center gap-1.5 ${linkClass}`}
                >
                  <ProjectAvatar
                    className="size-3.5 shrink-0 rounded-sm"
                    id={project.id}
                    avatarUrl={project.avatar_url}
                    name={project.name}
                  />
                  <span class="truncate">
                    {projectParts().at(-1) || project.name}
                  </span>
                </button>
              </>
            )}
          </Show>
          <Show when={model.currentSection} keyed>
            {(section) => (
              <>
                <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                <Link
                  href={section.href}
                  onClick={(event) => {
                    event.preventDefault();
                    section.open();
                  }}
                  className="shrink-0 cursor-pointer rounded-md px-1.5 py-1 text-fg-default hover:bg-[var(--glass-hover)]"
                >
                  {section.label}
                </Link>
              </>
            )}
          </Show>
          <Show when={model.commitSha}>
            {(sha) => (
              <>
                <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                <span
                  aria-current="page"
                  data-commit-breadcrumb
                  title={sha()}
                  class="shrink-0 font-mono font-semibold text-xs"
                >
                  {sha().slice(0, 8)}
                </span>
              </>
            )}
          </Show>
          {model.showMergeRequestBreadcrumb && (
            <>
              <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
              <span aria-current="page" class="font-mono font-semibold text-xs">
                !{model.mergeRequestIid}
              </span>
            </>
          )}
        </nav>
      )}
    </>
  );
};
