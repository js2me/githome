import { type JSX, splitProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { ChangesFileTreePayload } from '../model/vm';
import 'overlayscrollbars/overlayscrollbars.css';
import './styles.css';
import { FILE_ROW_HEIGHT, FileList } from './components/file-list.solid';
export const ChangesFileTree = (
  _props: ChangesFileTreePayload & {
    headerAction?: JSX.Element;
  },
) => {
  const [, payload] = splitProps(_props, ['headerAction']);
  return (
    <aside
      class="changes-file-tree flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--file-tree-border)] bg-[var(--file-tree-bg)]"
      style={
        {
          '--file-row-height': `${FILE_ROW_HEIGHT}px`,
        } as JSX.CSSProperties
      }
    >
      <div class="changes-file-tree__header">
        <span>{t('common.files')}</span>
        {!payload.hideCount && (
          <span class="changes-file-tree__count">{payload.changes.length}</span>
        )}
        {_props.headerAction}
      </div>
      {payload.changes.length > 0 && <FileList payload={payload} />}
    </aside>
  );
};
