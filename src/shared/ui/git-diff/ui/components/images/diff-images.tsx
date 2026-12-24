import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiffImages } from '../../../model/file-git-diff/content/images';
import { DiffImageViewer } from './diff-image-viewer';
import { ImagePanel } from './image-panel';
export const DiffImages = (_props: { images: FileGitDiffImages }) => {
  return (
    <div
      ref={(element) => bindElement(element, () => _props.images.attach)}
      class="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2"
    >
      <ImagePanel
        label={t('diff.before')}
        reviewUnit="before"
        preview={_props.images.before}
        onOpen={_props.images.open}
        onError={(url) => _props.images.decodeFailed('before', url)}
      />
      <ImagePanel
        label={t('diff.after')}
        reviewUnit="after"
        preview={_props.images.after}
        onOpen={_props.images.open}
        onError={(url) => _props.images.decodeFailed('after', url)}
      />
      {_props.images.opened &&
        [_props.images.before, _props.images.after].some(
          (preview) =>
            preview.status === 'ready' &&
            preview.url === _props.images.opened!.url,
        ) && (
          <DiffImageViewer
            url={_props.images.opened.url}
            title={_props.images.opened.title}
            onClose={_props.images.close}
          />
        )}
    </div>
  );
};
