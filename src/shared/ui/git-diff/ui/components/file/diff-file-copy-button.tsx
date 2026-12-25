import { type ViewModelProps, withViewModel } from 'mobx-view-model-solid';
import type { JSX } from 'solid-js';
import { cva } from 'yummies/css';
import { t } from '@/shared/lib/i18n';
import { DiffFileCopyVM } from '../../../model/copy-file';
import { CopiedIcon } from '../icons/copied-icon';
import { CopyFailedIcon } from '../icons/copy-failed-icon';

const diffFileCopyButtonVariants = cva(
  'inline-flex shrink-0 items-center justify-center rounded-md enabled:cursor-pointer enabled:hover:bg-brand-tint enabled:hover:text-brand-ink',
  {
    variants: {
      compact: {
        true: 'size-5 text-fg-muted [&_svg]:size-3.5',
        false:
          'size-7 border border-border-default bg-canvas-subtle text-fg-default',
      },
    },
    defaultVariants: {
      compact: false,
    },
  },
);
interface DiffFileCopyButtonProps extends ViewModelProps<DiffFileCopyVM> {
  label: string;
  compact?: boolean;
  icon: JSX.Element;
  getValue: () => string | Promise<string>;
}

// Keep DOM nodes out of the VM payload.
export const DiffFileCopyButton = withViewModel(
  DiffFileCopyVM,
  (props: DiffFileCopyButtonProps) => {
    const model = props.model;
    return (
      <button
        class={diffFileCopyButtonVariants({
          compact: props.compact,
        })}
        type="button"
        title={
          model.status === 'copied'
            ? t('review.copied')
            : model.status === 'failed'
              ? t('review.couldNotCopy')
              : props.label
        }
        aria-label={props.label}
        disabled={model.status === 'copied'}
        onClick={() => {
          void model.copy(props.getValue);
        }}
      >
        {model.status === 'copied' ? (
          <CopiedIcon />
        ) : model.status === 'failed' ? (
          <CopyFailedIcon />
        ) : (
          props.icon
        )}
      </button>
    );
  },
);
