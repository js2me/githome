import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { HomeRecentRequests } from '@/shared/ui/home-dashboard/ui/components/recent-requests';
import { HomePageVM } from '../../model/vm';
export const RecentRequests = () => {
  const model = useViewModel(HomePageVM);

  return (
    <HomeRecentRequests
      title={t('home.recentMergeRequests')}
      empty={t('home.noRecentMergeRequests')}
      items={model.recentMergeRequests.map((item) => ({
        id: item.id,
        href: model.globals.routes.mergeRequest.createUrl(
          {
            projectId: String(item.payload.projectId),
            mergeRequestIid: String(item.payload.mergeRequestIid),
          },
          undefined,
          false,
        ),
        title: item.title,
        reference: `${item.payload.projectPath}!${item.payload.mergeRequestIid}`,
        open: () => model.openRecentRequest(item),
      }))}
    />
  );
};
