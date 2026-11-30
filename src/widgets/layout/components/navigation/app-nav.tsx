import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import logo from '../../../../../resources/icons/128x128.png';
import type { LayoutVM } from '../../model/layout-vm';
import { ConnectionPicker } from '../connection-picker';
import { SettingsDialog } from '../settings-dialog';
import { CommandPalette } from './command-palette';

export const AppNav = observer(
  ({
    model,
    command,
    tabs,
    onHome,
  }: {
    model: LayoutVM;
    command?: ReactNode;
    tabs?: ReactNode;
    onHome?: () => void;
  }) => {
    return (
      <header className="workbench-header">
        <div className="workbench-toolbar">
          <button
            className="workbench-brand"
            type="button"
            aria-label={t('navigation.githomeHome')}
            onClick={onHome ?? model.openHome}
          >
            <img src={logo} alt="" className="size-5" />
          </button>
          {tabs}
          <div className="workbench-tools">
            {command ?? (!model.cloudSession && <CommandPalette />)}
            <ConnectionPicker model={model} />
            <SettingsDialog model={model} />
          </div>
        </div>
      </header>
    );
  },
);
