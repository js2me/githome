import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { MrFilesPane } from '../../../../model/changes/files-pane';

export const MrFilesResizer = observer(({ pane }: { pane: MrFilesPane }) => (
  <div
    ref={pane.attach}
    className="mr-files-resizer"
    role="separator"
    aria-label={t('review.resizeFilesPane')}
    aria-controls="mr-files-pane"
    aria-orientation="vertical"
    aria-valuemin={pane.minWidth}
    aria-valuemax={pane.maxWidth}
    aria-valuenow={pane.width}
    tabIndex={0}
    data-resizing={pane.resizing || undefined}
    onPointerDown={pane.startDrag}
    onPointerMove={pane.moveDrag}
    onPointerUp={pane.endDrag}
    onPointerCancel={pane.endDrag}
    onLostPointerCapture={pane.endDrag}
    onKeyDown={pane.resizeWithKeyboard}
  />
));
