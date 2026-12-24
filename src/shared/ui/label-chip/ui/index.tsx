import { cn } from '@/shared/lib/cn';
import { derived } from '@/shared/lib/solid/dom';
export interface RequestLabel {
  name: string;
  color?: string;
  description?: string | null;
}
const hexColor = (value: string | undefined) => {
  const hex = value?.replace(/^#/, '');
  if (hex && /^[0-9a-f]{6}$/i.test(hex)) return hex;
  if (hex && /^[0-9a-f]{3}$/i.test(hex))
    return [...hex].map((ch) => ch.repeat(2)).join('');
};
const foreground = (hex: string) => {
  const rgb = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179
    ? '#000'
    : '#fff';
};
export const LabelChip = (_props: {
  label: RequestLabel;
  className?: string;
}) => {
  const hex = derived(() => hexColor(_props.label.color));
  const split = derived(() => _props.label.name.lastIndexOf('::'));
  const scoped = derived(
    () => split.value > 0 && split.value < _props.label.name.length - 2,
  );
  return (
    <span
      class={cn(
        'inline-flex min-w-0 max-w-full overflow-hidden rounded-full bg-[var(--glass-selected)] font-medium text-fg-default text-xs [overflow-wrap:anywhere]',
        _props.className,
      )}
      style={
        hex.value
          ? {
              'background-color': `#${hex.value}`,
              color: foreground(hex.value),
            }
          : undefined
      }
      title={_props.label.description || _props.label.name}
    >
      {scoped.value ? (
        <>
          <span class="border-current/25 border-r px-2 py-0.5">
            {_props.label.name.slice(0, split.value)}
          </span>
          <span class="sr-only">::</span>
          <span class="px-2 py-0.5">
            {_props.label.name.slice(split.value + 2)}
          </span>
        </>
      ) : (
        <span class="px-2 py-0.5">{_props.label.name}</span>
      )}
    </span>
  );
};
