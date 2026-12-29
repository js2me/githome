import { useViewModel } from 'mobx-view-model-solid';
import type { JSX } from 'solid-js';
import type { GroupContents } from '@/shared/api/gitlab/endpoints/groups/get-group-overview';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { GroupPageVM } from '../../model/vm';
import { GroupTreeBranch } from './group-tree-branch';
import { GroupTreeDetails } from './group-tree-details';
export function GroupTree(props: { contents: GroupContents; depth?: number }) {
  const tree = useViewModel(GroupPageVM);

  return (
    <ul
      class="group-tree"
      style={
        {
          '--group-depth': Math.min(props.depth ?? 0, 8),
        } as JSX.CSSProperties
      }
    >
      {props.contents.subgroups.map((group) => (
        <GroupTreeBranch group={group} depth={props.depth ?? 0} />
      ))}
      {props.contents.projects.filter(visibleProject).map((project) => (
        <li class="group-tree-row">
          <div class="group-tree-name">
            <span class="group-tree-toggle-spacer" aria-hidden="true" />
            <Link
              className="group-tree-link"
              href={tree.globals.routes.repository.createUrl({
                projectId: project.id,
              })}
              title={project.path_with_namespace}
            >
              <ProjectAvatar
                className="size-5.5 shrink-0 rounded-lg"
                id={project.id}
                avatarUrl={project.avatar_url}
                name={project.name}
              />
              <span class="truncate">{project.name}</span>
            </Link>
          </div>
          <GroupTreeDetails item={project} />
        </li>
      ))}
    </ul>
  );
}
