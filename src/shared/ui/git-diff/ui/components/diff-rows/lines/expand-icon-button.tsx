import type { JSX } from 'solid-js';
export const ExpandIconButton = (_props: {
  title: string;
  isLoading: boolean;
  onClick: () => void;
  children: JSX.Element;
}) => {
  return (
    <button
      class="git-diff-expand-button"
      type="button"
      title={_props.title}
      aria-label={_props.title}
      disabled={_props.isLoading}
      onClick={_props.onClick}
    >
      {_props.children}
    </button>
  );
};
