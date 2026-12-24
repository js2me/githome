import { type JSX, mergeProps } from 'solid-js';
import type { GroupContents } from '@/shared/api/gitlab/endpoints/groups/get-group-overview';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { Link } from '@/shared/ui/route-link/ui';
import type { GroupPageVM } from '../../model/vm';
import { GroupTreeBranch } from './group-tree-branch';
import { GroupTreeDetails } from './group-tree-details';
export function GroupTree(_props: {
  contents: GroupContents;
  tree: GroupPageVM;
  depth?: number;
}) {
  const _values = mergeProps(
    {
      depth: 0,
    },
    _props,
  );
  return (
    <ul
      class="group-tree"
      style={
        {
          '--group-depth': Math.min(_values.depth, 8),
        } as JSX.CSSProperties
      }
    >
      {_values.contents.subgroups.map((group) => (
        <GroupTreeBranch
          group={group}
          depth={_values.depth}
          tree={_values.tree}
        />
      ))}
      {_values.contents.projects.map((project) => (
        <li class="group-tree-row">
          <div class="group-tree-name">
            <span class="group-tree-toggle-spacer" aria-hidden="true" />
            <Link
              className="group-tree-link"
              href={_values.tree.globals.routes.repository.createUrl({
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
