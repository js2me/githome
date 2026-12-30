import { t } from '@/shared/lib/i18n';
import { Comment } from '@/shared/lib/solid/icons';
import type { ImageAnnotations } from '../../../../model/images/notes';

export const ImagePinToggle = (props: { annotations: ImageAnnotations }) => {
  const label = () =>
    t(
      props.annotations.choosing
        ? 'diff.imagePointChoose'
        : props.annotations.selected
          ? 'diff.imagePointMove'
          : 'diff.imagePointAdd',
    );
  return (
    <button
      type="button"
      data-image-pin-choose
      aria-pressed={props.annotations.choosing}
      aria-label={label()}
      title={
        props.annotations.choosing ? t('diff.imagePointInstructions') : label()
      }
      onClick={() => props.annotations.choose()}
    >
      <Comment className="size-4" aria-hidden="true" />
      <span>{label()}</span>
    </button>
  );
};
