import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronRight, Folder, FolderOpen } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { GroupBranchVM } from '../../model/group-branch';
import { GroupTree } from './group-tree';
import { GroupTreeDetails } from './group-tree-details';
import { GroupTreeSkeleton } from './group-tree-skeleton';
export const GroupTreeBranch = withPropsViewModel(
  GroupBranchVM,
  ({ model }) => {
    const id = createUniqueId();
    const getIcon = () => (model.expanded ? FolderOpen : Folder);
    const data = derived(() => model.contents.data);
    return (
      <li class="min-w-0">
        <div class="group-tree-row" data-expanded={model.expanded}>
          <div class="group-tree-name">
            <button
              type="button"
              class="group-tree-toggle"
              aria-label={t(
                model.expanded
                  ? 'navigation.collapseBranch'
                  : 'navigation.expandBranch',
                {
                  v1: model.payload.group.name,
                },
              )}
              aria-expanded={model.expanded}
              aria-controls={id}
              onClick={model.toggle}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
            <Link
              className="group-tree-link group-tree-group-link"
              href={model.payload.tree.globals.routes.group.createUrl({
                groupPath: model.payload.group.full_path,
              })}
              title={model.payload.group.full_path}
            >
              <Dynamic
                component={getIcon()}
                className="size-4.5 shrink-0 text-fg-muted"
                aria-hidden="true"
              />
              <span class="truncate">{model.payload.group.name}</span>
            </Link>
          </div>
          <GroupTreeDetails item={model.payload.group} />
        </div>
        <div id={id} class="group-tree-branch" hidden={!model.expanded}>
          {model.expanded &&
            (model.contents.isLoading ? (
              <GroupTreeSkeleton depth={model.payload.depth + 1} />
            ) : model.contents.error ? (
              <div class="group-tree-branch-status" role="alert">
                {t('group.couldNotLoadTheGroup')} {model.contents.error.message}{' '}
                <button
                  type="button"
                  class="cursor-pointer underline"
                  onClick={() => void model.contents.refetch()}
                >
                  {t('common.retry')}
                </button>
              </div>
            ) : data.value &&
              (data.value.subgroups.length || data.value.projects.length) ? (
              <GroupTree
                contents={data.value}
                tree={model.payload.tree}
                depth={model.payload.depth + 1}
              />
            ) : data.value ? (
              <p class="group-tree-branch-status">
                {t('group.thisGroupHasNoSubgroupsOrRepositories')}
              </p>
            ) : null)}
        </div>
      </li>
    );
  },
);
