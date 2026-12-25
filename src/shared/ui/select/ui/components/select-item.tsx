import { cn } from '@/shared/lib/cn';
import type { SelectOption } from '../../model/vm';

const optionClass =
  'flex w-full items-center gap-2 rounded-md py-1.5 ps-1.5 pe-3 text-start hover:bg-info-surface focus-visible:bg-info-surface disabled:opacity-50';

export function SelectItem(props: {
  option: SelectOption;
  onClose: () => void;
}) {
  const controlClass = () =>
    cn(
      optionClass,
      props.option.selected &&
        'bg-[var(--glass-selected)] font-semibold text-[var(--glass-accent)]',
    );
  const content = (
    <>
      {props.option.icon && (
        <span aria-hidden="true" class="shrink-0 [&>svg]:size-4">
          {props.option.icon}
        </span>
      )}
      {props.option.label}
    </>
  );
  return (
    <li
      class={cn(
        props.option.separatorBefore &&
          'mt-1 border-border-default border-t pt-1',
      )}
    >
      {'href' in props.option ? (
        <a
          class={controlClass()}
          aria-label={props.option.ariaLabel}
          aria-current={props.option.selected || undefined}
          href={props.option.href}
          target={props.option.target}
          rel={props.option.target === '_blank' ? 'noreferrer' : undefined}
          onClick={props.onClose}
        >
          {content}
        </a>
      ) : (
        <button
          class={controlClass()}
          aria-current={props.option.selected || undefined}
          type="button"
          disabled={!props.option.onSelect}
          onClick={() => {
            if ('onSelect' in props.option) props.option.onSelect?.();
            props.onClose();
          }}
        >
          {content}
        </button>
      )}
    </li>
  );
}
