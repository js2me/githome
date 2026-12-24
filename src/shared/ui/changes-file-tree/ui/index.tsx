import { observer } from 'mobx-react-lite';
import type { CSSProperties, ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import { SolidHost } from '@/shared/ui/solid-host/ui';
import type { ChangesFileTreePayload } from '../model/vm';
import 'overlayscrollbars/overlayscrollbars.css';
import './styles.css';
import { FILE_ROW_HEIGHT, FileList } from './components/file-list.solid';

export const ChangesFileTree = observer(
  ({
    headerAction,
    ...payload
  }: ChangesFileTreePayload & { headerAction?: ReactNode }) => (
    <aside
      className="changes-file-tree flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--file-tree-border)] bg-[var(--file-tree-bg)]"
      style={{ '--file-row-height': `${FILE_ROW_HEIGHT}px` } as CSSProperties}
    >
      <div className="changes-file-tree__header">
        <span>{t('common.files')}</span>
        {!payload.hideCount && (
          <span className="changes-file-tree__count">
            {payload.changes.length}
          </span>
        )}
        {headerAction}
      </div>
      {payload.changes.length > 0 && (
        <SolidHost view={FileList} payload={payload} />
      )}
    </aside>
  ),
);
