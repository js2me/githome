import { observer } from 'mobx-react-lite';
import { AccountSwitcher } from '@/features/workspace-navigation/ui';
import { t } from '@/shared/lib/i18n';
import { HomeDashboard } from '@/shared/ui/home-dashboard/ui';
import { HomeCommand } from '@/shared/ui/home-dashboard/ui/components/command';
import { HomeRecentRequests } from '@/shared/ui/home-dashboard/ui/components/recent-requests';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';
import { GithubInbox } from './inbox';
import { GithubRepositories } from './repositories';

export const GithubDashboard = observer(
  ({ model }: { model: GithubNavigation }) => (
    <HomeDashboard
      connection="https://github.com"
      account={<AccountSwitcher />}
      command={
        <HomeCommand
          label={t('forge.jumpToPullRequest')}
          value={model.draft}
          canSubmit={model.canSubmit}
          onChange={model.setDraft}
          onSubmit={model.submit}
        />
      }
      hint={t('forge.inboxHint')}
      review={<GithubInbox model={model} />}
      projects={<GithubRepositories model={model} />}
      recent={
        <HomeRecentRequests
          title={t('forge.recentPullRequests')}
          empty={t('forge.noRecentPullRequests')}
          items={model.recentRequests.map((item) => {
            const { owner, repo, number } = item.payload;
            const reference = `${owner}/${repo}#${number}`;
            return {
              id: item.id,
              href: model.parent.resourceHref(`${owner}/${repo}`, number),
              title: item.title || reference,
              reference,
              open: () => model.parent.globals.navigation.forge.select(item),
            };
          })}
        />
      }
    />
  ),
);
