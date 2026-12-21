import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { AnalyticsDashboard } from '@/widgets/analytics/ui';
import { UserAnalyticsPageVM } from '../model/vm';

export const UserAnalyticsPage = withViewModel(
  UserAnalyticsPageVM,
  ({ model }) =>
    model.target ? (
      <AnalyticsDashboard scope={{ kind: 'user', target: model.target }} />
    ) : (
      <StatusMessage error>{t('users.notFound')}</StatusMessage>
    ),
);
