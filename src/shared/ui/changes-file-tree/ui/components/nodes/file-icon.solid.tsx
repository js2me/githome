/** @jsxImportSource solid-js */
import { createMemo, Show } from 'solid-js';
import {
  getFileTypeIconUrl,
  resolveFileTypeIcon,
} from '@/shared/lib/file-tree/file-type-icon';

export function FileIcon(props: {
  path: string;
  folder: boolean;
  expanded: boolean;
}) {
  const icon = createMemo(() =>
    resolveFileTypeIcon(
      props.path,
      props.folder,
      props.folder && props.expanded,
    ),
  );
  const light = createMemo(() => getFileTypeIconUrl(`${icon()}_light`));
  return (
    <>
      <img
        src={getFileTypeIconUrl(icon())}
        class={light() ? 'hidden dark:block' : undefined}
        width={16}
        height={16}
        alt=""
        draggable={false}
      />
      <Show when={light()}>
        {(url) => (
          <img
            src={url()}
            class="dark:hidden"
            width={16}
            height={16}
            alt=""
            draggable={false}
          />
        )}
      </Show>
    </>
  );
}
