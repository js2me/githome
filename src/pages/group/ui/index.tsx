import { withViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { ChevronUp, Folders } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { GroupPageVM } from '../model/vm';
import { GroupTree } from './components/group-tree';
import { GroupTreeSkeleton } from './components/group-tree-skeleton';
import './group-workspace.css';
export const GroupPage = withViewModel(GroupPageVM, ({ model }) => {
  const _data = derived(() => model.overview);
  const groupPath = derived(
    () =>
      _data.value?.data?.group.full_path ||
      model.globals.routes.group.params?.groupPath ||
      '',
  );
  const groupName = derived(
    () => _data.value?.data?.group.name || groupPath.value.split('/').at(-1),
  );
  const hasContents = derived(
    () =>
      _data.value?.data &&
      (_data.value?.data.subgroups.length > 0 ||
        _data.value?.data.projects.length > 0),
  );
  return (
    <section
      ref={(element) => bindElement(element, () => model.keyboard.root)}
      class="group-workspace"
      aria-labelledby="group-workspace-title"
    >
      <header class="group-workspace-summary">
        <span class="group-workspace-icon" aria-hidden="true">
          <Folders className="size-5" />
        </span>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <h1 id="group-workspace-title" class="min-w-0">
              {groupName.value}
            </h1>
            {_data.value?.data?.group.web_url && (
              <CopyButton
                className="glass-control grid size-7 shrink-0 place-items-center rounded-md"
                value={_data.value?.data.group.web_url}
                iconOnly
              />
            )}
          </div>
          <p class="group-workspace-path">{groupPath.value}</p>
          {_data.value?.data?.group.description && (
            <p class="group-workspace-description">
              {_data.value?.data.group.description}
            </p>
          )}
        </div>
      </header>
      {!model.globals.stores.settings.activeConnection && (
        <StatusMessage className="m-4">
          {t('group.connectToGitlabToOpenTheGroup')}
        </StatusMessage>
      )}
      {_data.value?.error && (
        <StatusMessage className="m-4" error>
          {t('group.couldNotLoadTheGroup')} {_data.value?.error.message}{' '}
          <button
            type="button"
            class="cursor-pointer underline"
            onClick={() => void model.overview?.refetch()}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {_data.value?.isLoading || hasContents.value ? (
        <section class="group-tree-section" aria-labelledby="group-tree-title">
          <header class="group-tree-toolbar">
            <h2 id="group-tree-title">{t('group.tree')}</h2>
            {!!_data.value?.data?.subgroups.length && (
              <button
                type="button"
                class="glass-control group-tree-collapse"
                disabled={model.expanded.size === 0}
                onClick={model.collapseAll}
              >
                <ChevronUp className="size-3.5" aria-hidden="true" />
                {t('group.collapseAll')}
              </button>
            )}
          </header>
          <div class="group-tree-columns" aria-hidden="true">
            <span>{t('group.name')}</span>
            <span class="group-tree-description">{t('group.description')}</span>
            <span class="group-tree-default-branch">
              {t('analytics.defaultBranch')}
            </span>
            <span class="group-tree-last-activity">
              {t('group.lastActivity')}
            </span>
            <span class="group-tree-visibility">{t('group.visibility')}</span>
          </div>
          {_data.value?.isLoading ? (
            <GroupTreeSkeleton />
          ) : _data.value?.data ? (
            <GroupTree contents={_data.value?.data} tree={model} />
          ) : null}
        </section>
      ) : _data.value?.data ? (
        <StatusMessage className="m-4">
          {t('group.thisGroupHasNoSubgroupsOrRepositories')}
        </StatusMessage>
      ) : null}
    </section>
  );
});
