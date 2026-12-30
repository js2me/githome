import { withViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { GitLabEmail } from '@/features/notifications/gitlab-email/ui';
import { ResourceManagement } from '@/features/resource-management/ui';
import { ResourceState } from '@/features/resource-management/ui/components/resource-state';
import { TeamPanel } from '@/pages/repository/pages/team/ui/components/team-panel';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Folders, Persons } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GroupAvatar } from '@/shared/ui/group-avatar/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { GroupPageVM } from '../model/vm';
import { GroupSearchResults } from './components/group-search-results';
import { GroupToolbar } from './components/group-toolbar';
import { GroupTree } from './components/group-tree';
import { GroupTreeSkeleton } from './components/group-tree-skeleton';
import './group-workspace.css';
export const GroupPage = withViewModel(GroupPageVM, ({ model }) => {
  const [team, setTeam] = createSignal(false);
  const connection = () => model.globals.stores.settings.activeConnection;
  const group = () => model.overview?.data?.group;
  const groupId = () => group()?.id;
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
          <GroupAvatar
            group={group()}
            className="size-full rounded-[5px] object-cover"
          >
            <Folders className="size-5" />
          </GroupAvatar>
        </span>
        <div class="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 id="group-workspace-title" class="min-w-0">
                {model.overview?.data?.group.name ||
                  groupPath().split('/').at(-1)}
              </h1>
              <ResourceState
                resource={model.overview?.data?.group}
                parentDeletion={model.overview?.data?.access?.parentDeletion}
              />
              {model.overview?.data?.group.web_url && (
                <CopyButton
                  className="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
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
          {groupId() && (
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                class="gh-btn aria-pressed:bg-[var(--glass-selected)] aria-pressed:text-[var(--glass-accent)]"
                aria-label={t('team.title')}
                title={t('team.title')}
                aria-pressed={team()}
                onClick={() => setTeam(!team())}
              >
                <Persons aria-hidden="true" />
                <span class="hidden min-[400px]:inline">{t('team.title')}</span>
              </button>
              <ResourceManagement
                subject={{ kind: 'groups', id: groupId()! }}
                canCreate={model.canCreate}
                access={model.overview?.data?.access}
              />
              <Show when={!model.overview?.data?.access?.parentDeletion}>
                <GitLabEmail resource={group()} />
              </Show>
            </div>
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
            scope={{
              connection: connection()!,
              groupId: groupId()!,
              group: group(),
            }}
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
          <GroupToolbar />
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
          {model.search.enabled ? (
            <GroupSearchResults />
          ) : model.overview?.isLoading ? (
            <GroupTreeSkeleton />
          ) : model.overview?.data ? (
            <GroupTree contents={model.overview?.data} />
          ) : null}
        </section>
      ) : model.overview?.data ? (
        <StatusMessage className="m-4">
          {t(
            model.overview.data.contentsUnavailable
              ? 'group.contentsUnavailable'
              : 'group.thisGroupHasNoSubgroupsOrRepositories',
          )}
        </StatusMessage>
      ) : null}
    </section>
  );
});
