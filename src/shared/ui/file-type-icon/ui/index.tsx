import { cn } from '@/shared/lib/cn';
import {
  getFileTypeIconUrl,
  resolveFileTypeIcon,
} from '@/shared/lib/file-tree/file-type-icon';
import { derived } from '@/shared/lib/solid/dom';

interface FileTypeIconProps {
  path: string;
  folder?: boolean;
  expanded?: boolean;
  className?: string;
}
export function FileTypeIcon(_props: FileTypeIconProps) {
  const icon = derived(() =>
    resolveFileTypeIcon(_props.path, _props.folder, _props.expanded),
  );
  const light = derived(() => getFileTypeIconUrl(`${icon.value}_light`));
  return (
    <>
      <img
        src={getFileTypeIconUrl(icon.value)}
        class={cn(_props.className, light.value && 'hidden dark:block')}
        width={16}
        height={16}
        alt=""
        draggable={false}
      />
      {light.value && (
        <img
          src={light.value}
          class={cn(_props.className, 'dark:hidden')}
          width={16}
          height={16}
          alt=""
          draggable={false}
        />
      )}
    </>
  );
}
