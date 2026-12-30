import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { MagnifierPlus } from '@/shared/lib/solid/icons';
import {
  formatImageBytes,
  type ImageComparison,
} from '../../../model/images/comparison';

const modes = {
  split: 'diff.imagesSplit',
  swipe: 'diff.imagesSwipe',
  blend: 'diff.imagesBlend',
  difference: 'diff.imagesDifference',
} as const;

export const ImageModes = (props: {
  comparison: ImageComparison;
  onExpand?: () => void;
}) => {
  const change = () =>
    props.comparison.pair.after.bytes - props.comparison.pair.before.bytes;
  return (
    <div class="diff-image-toolbar">
      <div
        role="group"
        aria-label={t('diff.imagesMode')}
        class="diff-image-modes"
      >
        <For each={Object.keys(modes) as (keyof typeof modes)[]}>
          {(mode) => (
            <button
              type="button"
              data-image-mode={mode}
              aria-pressed={props.comparison.mode === mode}
              onClick={() => props.comparison.onMode(mode)}
            >
              {t(modes[mode])}
            </button>
          )}
        </For>
      </div>
      <Show when={change() !== 0}>
        <span class="diff-image-delta" title={t('diff.imagesDelta')}>
          <span class="sr-only">{t('diff.imagesDelta')} </span>
          {change() > 0 ? '+' : ''}
          {formatImageBytes(change())}
        </span>
      </Show>
      <Show when={props.onExpand}>
        <button
          type="button"
          class="diff-image-expand"
          data-image-expand
          aria-haspopup="dialog"
          aria-label={t('diff.imagesExpand')}
          title={t('diff.imagesExpand')}
          onClick={() => props.onExpand?.()}
        >
          <MagnifierPlus className="size-4" aria-hidden="true" />
        </button>
      </Show>
    </div>
  );
};
