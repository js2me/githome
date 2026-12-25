import type { JSX } from 'solid-js';
export const ExpandIconButton = (props: {
  title: string;
  isLoading: boolean;
  onClick: () => void;
  children: JSX.Element;
}) => {
  return (
    <button
      class="git-diff-expand-button"
      type="button"
      title={props.title}
      aria-label={props.title}
      disabled={props.isLoading}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
};
