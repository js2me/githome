import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiffImages } from '../../../model/file-git-diff/content/images';
import { DiffImageViewer } from './diff-image-viewer';
import { ImageMix } from './image-mix';
import { ImageModes } from './image-modes';
import { ImagePanel } from './image-panel';
import { ImageStage } from './image-stage';
import './images.css';

export const DiffImages = (props: { images: FileGitDiffImages }) => {
  return (
    <div
      ref={(element) => bindElement(element, () => props.images.attach)}
      class="diff-images"
    >
      <Show when={props.images.comparison}>
        {(comparison) => (
          <ImageModes
            comparison={comparison()}
            onExpand={props.images.openComparison}
          />
        )}
      </Show>
      <Show
        when={props.images.mode !== 'split' && props.images.comparison}
        fallback={
          <div class="diff-image-panels">
            <ImagePanel
              label={t('diff.before')}
              reviewUnit="before"
              preview={props.images.before}
              pair={props.images.comparison?.pair}
              onOpen={props.images.open}
              onError={(url) => props.images.decodeFailed('before', url)}
              onRetry={() => props.images.retry('before')}
            />
            <ImagePanel
              label={t('diff.after')}
              reviewUnit="after"
              preview={props.images.after}
              annotations={
                !props.images.opened
                  ? props.images.notes.annotations
                  : undefined
              }
              pair={props.images.comparison?.pair}
              onOpen={props.images.open}
              onError={(url) => props.images.decodeFailed('after', url)}
              onRetry={() => props.images.retry('after')}
            />
          </div>
        }
      >
        {(comparison) => (
          <div class="overflow-hidden rounded-md border border-[var(--diff-border)]">
            <div class="diff-image-overlay">
              <ImageStage comparison={comparison()} />
            </div>
            <ImageMix comparison={comparison()} />
          </div>
        )}
      </Show>
      <Show when={props.images.opened} keyed>
        {(opened) => (
          <DiffImageViewer
            url={opened.url}
            comparison={opened.url ? undefined : props.images.comparison}
            annotations={
              props.images.after.status === 'ready' &&
              props.images.after.url === opened.url
                ? props.images.notes.annotations
                : undefined
            }
            title={opened.title}
            onClose={props.images.close}
          />
        )}
      </Show>
    </div>
  );
};
