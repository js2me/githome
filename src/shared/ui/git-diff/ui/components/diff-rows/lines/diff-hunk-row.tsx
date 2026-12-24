import { diffGridClassName } from '../grid-class';
export const DiffHunkRow = (_props: { header: string }) => {
  return (
    <div class={diffGridClassName}>
      <div class="git-diff-hunk">{_props.header}</div>
    </div>
  );
};
