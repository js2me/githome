import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { MrFilesPane } from '../../model/files-pane';
export const MrFilesResizer = (_props: { pane: MrFilesPane }) => {
  return (
    <div
      ref={(element) => bindElement(element, () => _props.pane.attach)}
      class="mr-files-resizer"
      role="separator"
      aria-label={t('review.resizeFilesPane')}
      aria-controls="mr-files-pane"
      aria-orientation="vertical"
      aria-valuemin={_props.pane.minWidth}
      aria-valuemax={_props.pane.maxWidth}
      aria-valuenow={_props.pane.width}
      tabIndex={0}
      data-resizing={_props.pane.resizing || undefined}
      onPointerDown={_props.pane.startDrag}
      onPointerMove={_props.pane.moveDrag}
      onPointerUp={_props.pane.endDrag}
      onPointerCancel={_props.pane.endDrag}
      onLostPointerCapture={_props.pane.endDrag}
      onKeyDown={_props.pane.resizeWithKeyboard}
    />
  );
};
