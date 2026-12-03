import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { HomeCommand } from '@/shared/ui/home-dashboard/ui/components/command';
import type { InboxCommandModel } from '../../model/inbox-command';

export const InboxCommand = observer(
  ({ model }: { model: InboxCommandModel }) => (
    <HomeCommand
      compact
      label={t('workbench.inboxSearch')}
      value={model.value}
      busy={model.busy}
      error={model.error?.message}
      canSubmit={model.canSubmit}
      onChange={model.setValue}
      onSubmit={() => void model.submit()}
    />
  ),
);
