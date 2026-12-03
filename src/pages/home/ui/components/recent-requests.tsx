import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { HomeRecentRequests } from '@/shared/ui/home-dashboard/ui/components/recent-requests';
import type { HomePageVM } from '../../model/vm';

export const RecentRequests = observer(({ model }: { model: HomePageVM }) => (
  <HomeRecentRequests
    title={t('home.recentMergeRequests')}
    empty={t('home.noRecentMergeRequests')}
    items={model.recentMergeRequests.map((item) => ({
      id: item.id,
      title: item.title,
      reference: `${item.payload.projectPath}!${item.payload.mergeRequestIid}`,
      open: () => model.openRecentRequest(item),
    }))}
  />
));
