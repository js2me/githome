import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, type JSX, Show } from 'solid-js';
import { ResourceState } from '@/features/resource-management/ui/components/resource-state';
import type { GroupContents } from '@/shared/api/gitlab/endpoints/groups/get-group-overview';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { GroupPageVM } from '../../model/vm';
import { GroupTreeBranch } from './group-tree-branch';
import { GroupTreeDetails } from './group-tree-details';
export function GroupTree(props: { contents: GroupContents; depth?: number }) {
  const tree = useViewModel(GroupPageVM);
  const subgroups = createMemo(
    () => new Map(props.contents.subgroups.map((group) => [group.id, group])),
  );
  const projects = createMemo(
    () =>
      new Map(
        props.contents.projects
          .filter(visibleProject)
          .map((project) => [project.id, project]),
      ),
  );

  return (
    <ul
      class="group-tree"
      style={
        {
          '--group-depth': Math.min(props.depth ?? 0, 8),
        } as JSX.CSSProperties
      }
    >
      {/* Refresh cached metadata without recreating focused links or expanded branches. */}
      <For each={[...subgroups().keys()]}>
        {(id) => (
          <Show when={subgroups().get(id)}>
            {(group) => (
              <GroupTreeBranch group={group()} depth={props.depth ?? 0} />
            )}
          </Show>
        )}
      </For>
      <For each={[...projects().keys()]}>
        {(id) => (
          <Show when={projects().get(id)}>
            {(project) => (
              <li class="group-tree-row">
                <div class="group-tree-name">
                  <span class="group-tree-toggle-spacer" aria-hidden="true" />
                  <Link
                    className="group-tree-link"
                    href={tree.globals.routes.repository.createUrl({
                      projectId: id,
                    })}
                    title={project().path_with_namespace}
                  >
                    <ProjectAvatar
                      className="size-5.5 shrink-0 rounded-lg"
                      id={id}
                      avatarUrl={project().avatar_url}
                      name={project().name}
                    />
                    <span class="truncate">{project().name}</span>
                    <ResourceState resource={project()} />
                  </Link>
                </div>
                <GroupTreeDetails item={project()} />
              </li>
            )}
          </Show>
        )}
      </For>
    </ul>
  );
}
