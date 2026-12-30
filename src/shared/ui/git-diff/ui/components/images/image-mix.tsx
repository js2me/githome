import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  type ImageComparison,
  imageMetadata,
} from '../../../model/images/comparison';

export const ImageMix = (props: { comparison: ImageComparison }) => {
  const adjustable = () =>
    props.comparison.mode === 'swipe' || props.comparison.mode === 'blend';
  return (
    <div class="diff-image-mix">
      <div>
        <strong>{t('diff.before')}</strong>
        {adjustable() && <span>{props.comparison.position}%</span>}
        <small>{imageMetadata(props.comparison.pair.before)}</small>
      </div>
      <Show when={adjustable()}>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label={t(
            props.comparison.mode === 'swipe'
              ? 'diff.imagesDivider'
              : 'diff.imagesOpacity',
          )}
          aria-valuetext={`${t('diff.before')} ${props.comparison.position}%, ${t('diff.after')} ${100 - props.comparison.position}%`}
          value={props.comparison.position}
          onInput={(event) =>
            props.comparison.onPosition(event.currentTarget.valueAsNumber)
          }
        />
      </Show>
      <Show when={props.comparison.mode === 'difference'}>
        <span>{t('diff.imagesDifferenceHint')}</span>
      </Show>
      <div>
        <strong>{t('diff.after')}</strong>
        {adjustable() && <span>{100 - props.comparison.position}%</span>}
        <small>{imageMetadata(props.comparison.pair.after)}</small>
      </div>
    </div>
  );
};
