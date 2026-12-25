import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { MrFilesPane } from '../../model/files-pane';
export const MrFilesResizer = (props: { pane: MrFilesPane }) => {
  return (
    <div
      ref={(element) => bindElement(element, () => props.pane.attach)}
      class="mr-files-resizer"
      role="separator"
      aria-label={t('review.resizeFilesPane')}
      aria-controls="mr-files-pane"
      aria-orientation="vertical"
      aria-valuemin={props.pane.minWidth}
      aria-valuemax={props.pane.maxWidth}
      aria-valuenow={props.pane.width}
      tabIndex={0}
      data-resizing={props.pane.resizing || undefined}
      onPointerDown={props.pane.startDrag}
      onPointerMove={props.pane.moveDrag}
      onPointerUp={props.pane.endDrag}
      onPointerCancel={props.pane.endDrag}
      onLostPointerCapture={props.pane.endDrag}
      onKeyDown={props.pane.resizeWithKeyboard}
    />
  );
};
