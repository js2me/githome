import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiffImages } from '../../../model/file-git-diff/content/images';
import { DiffImageViewer } from './diff-image-viewer';
import { ImagePanel } from './image-panel';
export const DiffImages = (props: { images: FileGitDiffImages }) => {
  return (
    <div
      ref={(element) => bindElement(element, () => props.images.attach)}
      class="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2"
    >
      <ImagePanel
        label={t('diff.before')}
        reviewUnit="before"
        preview={props.images.before}
        onOpen={props.images.open}
        onError={(url) => props.images.decodeFailed('before', url)}
      />
      <ImagePanel
        label={t('diff.after')}
        reviewUnit="after"
        preview={props.images.after}
        onOpen={props.images.open}
        onError={(url) => props.images.decodeFailed('after', url)}
      />
      {props.images.opened &&
        [props.images.before, props.images.after].some(
          (preview) =>
            preview.status === 'ready' &&
            preview.url === props.images.opened!.url,
        ) && (
          <DiffImageViewer
            url={props.images.opened.url}
            title={props.images.opened.title}
            onClose={props.images.close}
          />
        )}
    </div>
  );
};
