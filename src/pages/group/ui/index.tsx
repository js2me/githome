import { withViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { ResourceManagement } from '@/features/resource-management/ui';
import { TeamPanel } from '@/pages/repository/pages/team/ui/components/team-panel';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronUp, Folders } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { GroupPageVM } from '../model/vm';
import { GroupTree } from './components/group-tree';
import { GroupTreeSkeleton } from './components/group-tree-skeleton';
import './group-workspace.css';
export const GroupPage = withViewModel(GroupPageVM, ({ model }) => {
  const [team, setTeam] = createSignal(false);
  const connection = () => model.globals.stores.settings.activeConnection;
  const groupId = () => model.overview?.data?.group.id;
  const groupPath = () =>
    model.overview?.data?.group.full_path ||
    model.globals.routes.group.params?.groupPath ||
    '';

  const hasContents = () =>
    model.overview?.data &&
    (model.overview?.data.subgroups.length > 0 ||
      model.overview?.data.projects.some(visibleProject));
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
          <div class="flex flex-wrap items-center gap-2">
            <h1 id="group-workspace-title" class="min-w-0">
              {model.overview?.data?.group.name ||
                groupPath().split('/').at(-1)}
            </h1>
            {model.overview?.data?.group && (
              <ResourceManagement
                subject={{ kind: 'groups', id: model.overview.data.group.id }}
              />
            )}
            {groupId() && (
              <button
                type="button"
                class="glass-control rounded-md px-2 py-1.5 text-xs"
                aria-pressed={team()}
                onClick={() => setTeam(!team())}
              >
                {t('team.title')}
              </button>
            )}
            {model.overview?.data?.group.web_url && (
              <CopyButton
                className="glass-control grid size-7 shrink-0 place-items-center rounded-md"
                value={model.overview?.data.group.web_url}
                iconOnly
              />
            )}
          </div>
          <p class="group-workspace-path">{groupPath()}</p>
          {model.overview?.data?.group.description && (
            <p class="group-workspace-description">
              {model.overview?.data.group.description}
            </p>
          )}
        </div>
      </header>
      <Show
        when={
          team() &&
          connection() &&
          groupId() &&
          JSON.stringify([
            connection()?.id,
            connection()?.credentialsRevision,
            groupId(),
          ])
        }
        keyed
      >
        <div class="p-4">
          <TeamPanel
            scope={{ connection: connection()!, groupId: groupId()! }}
          />
        </div>
      </Show>
      {!model.globals.stores.settings.activeConnection && (
        <StatusMessage className="m-4">
          {t('group.connectToGitlabToOpenTheGroup')}
        </StatusMessage>
      )}
      {model.overview?.error && (
        <StatusMessage className="m-4" error>
          {t('group.couldNotLoadTheGroup')} {model.overview?.error.message}{' '}
          <button
            type="button"
            class="cursor-pointer underline"
            onClick={() => void model.overview?.refetch()}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {model.overview?.isLoading || hasContents() ? (
        <section class="group-tree-section" aria-labelledby="group-tree-title">
          <header class="group-tree-toolbar">
            <h2 id="group-tree-title">{t('group.tree')}</h2>
            {!!model.overview?.data?.subgroups.length && (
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
          {model.overview?.isLoading ? (
            <GroupTreeSkeleton />
          ) : model.overview?.data ? (
            <GroupTree contents={model.overview?.data} />
          ) : null}
        </section>
      ) : model.overview?.data ? (
        <StatusMessage className="m-4">
          {t('group.thisGroupHasNoSubgroupsOrRepositories')}
        </StatusMessage>
      ) : null}
    </section>
  );
});
