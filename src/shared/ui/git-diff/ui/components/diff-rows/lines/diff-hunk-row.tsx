import { diffGridClassName } from '../grid-class';
export const DiffHunkRow = (props: { header: string }) => {
  return (
    <div class={diffGridClassName}>
      <div class="git-diff-hunk">{props.header}</div>
    </div>
  );
};
