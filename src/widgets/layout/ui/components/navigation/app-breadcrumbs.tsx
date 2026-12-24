import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronRight } from '@/shared/lib/solid/icons';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { Link } from '@/shared/ui/route-link/ui';
import type { LayoutVM } from '../../../model/vm';

const crumbClass = 'min-w-0 truncate rounded-md px-1.5 py-1';
const linkClass = `${crumbClass} hover:bg-[var(--glass-hover)]`;
export const AppBreadcrumbs = () => {
  const model = useViewModel<LayoutVM>();
  const project = derived(() => model.repositoryBreadcrumb);
  const groupPath = derived(() => model.globals.routes.group.params?.groupPath);
  const section = derived(() => model.currentSection);
  const projectParts = derived(
    () => project.value?.path_with_namespace.split('/') ?? [],
  );
  const projectSlug = derived(() => projectParts.value.at(-1));
  const groups = derived(() =>
    groupPath.value
      ? groupPath.value.split('/')
      : projectParts.value.slice(0, -1),
  );
  return (
    <>
      {(() => {
        if (!project.value && !groupPath.value) return null;
        return (
          <nav
            aria-label={
              project.value
                ? t('navigation.projectPath')
                : t('navigation.groupPath')
            }
            class="workbench-breadcrumbs"
          >
            {groups.value.map((name, i) => {
              const path = groups.value.slice(0, i + 1).join('/');
              const current = !project.value && i === groups.value.length - 1;
              return (
                <>
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {project.value?.namespace?.kind === 'user' ? (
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
            {project.value && (
              <>
                {groups.value.length > 0 && <span aria-hidden="true">/</span>}
                <button
                  type="button"
                  title={project.value.path_with_namespace}
                  aria-current={section.value ? undefined : 'page'}
                  data-workspace-href={model.sectionHref(
                    model.globals.routes.repository,
                  )}
                  onClick={model.openRepository}
                  class={`flex cursor-pointer items-center gap-1.5 ${linkClass}`}
                >
                  <ProjectAvatar
                    className="size-3.5 shrink-0 rounded-sm"
                    id={project.value.id}
                    avatarUrl={project.value.avatar_url}
                    name={project.value.name}
                  />
                  <span class="truncate">
                    {projectSlug.value || project.value.name}
                  </span>
                </button>
              </>
            )}
            {section.value && (
              <>
                <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                <Link
                  href={section.value.href}
                  onClick={(event) => {
                    event.preventDefault();
                    section.value!.open();
                  }}
                  className="shrink-0 cursor-pointer rounded-md px-1.5 py-1 text-fg-default hover:bg-[var(--glass-hover)]"
                >
                  {section.value.label}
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
