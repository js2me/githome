import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { HomeCommand } from '@/shared/ui/home-dashboard/ui/components/command';
import { HomePageVM } from '../../model/vm';
export const InboxCommand = () => {
  const home = useViewModel(HomePageVM);
  const model = home.command;
  return (
    <HomeCommand
      compact
      label={t('workbench.inboxSearch')}
      value={model.value}
      busy={model.busy}
      error={model.error?.message}
      canSubmit={model.canSubmit}
      onChange={(value) => {
        if (window.matchMedia('(max-width: 790px)').matches && value.trim())
          home.groups.filter.show('requests');
        model.setValue(value);
      }}
      onSubmit={() => void model.submit()}
    />
  );
};
