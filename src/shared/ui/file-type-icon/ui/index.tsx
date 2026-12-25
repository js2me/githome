import { createMemo } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import {
  getFileTypeIconUrl,
  resolveFileTypeIcon,
} from '@/shared/lib/file-tree/file-type-icon';

interface FileTypeIconProps {
  path: string;
  folder?: boolean;
  expanded?: boolean;
  className?: string;
}
export function FileTypeIcon(props: FileTypeIconProps) {
  const icon = createMemo(() =>
    resolveFileTypeIcon(
      props.path,
      props.folder,
      props.folder && props.expanded,
    ),
  );
  const light = () => getFileTypeIconUrl(`${icon()}_light`);
  return (
    <>
      <img
        src={getFileTypeIconUrl(icon())}
        class={cn(props.className, light() && 'hidden dark:block')}
        width={16}
        height={16}
        alt=""
        draggable={false}
      />
      {light() && (
        <img
          src={light()}
          class={cn(props.className, 'dark:hidden')}
          width={16}
          height={16}
          alt=""
          draggable={false}
        />
      )}
    </>
  );
}
