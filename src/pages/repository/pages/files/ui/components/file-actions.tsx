import {
  ArrowUpRightFromSquare,
  Code,
  EllipsisVertical,
  Eye,
  Link,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { CopyContentIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-content-icon';
import { CopyNameIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-name-icon';
import { CopyPathIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-path-icon';
import type { FilesPageVM } from '../../model/vm';

const menuItem =
  'flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-start hover:bg-info-surface focus-visible:bg-info-surface disabled:opacity-50';
const inlineItem =
  'glass-control flex h-6 min-w-8 items-center justify-center rounded-md px-2 disabled:opacity-50';

type FileAction = { key: MessageKey; icon: ReactNode } & (
  | { href: string }
  | { run?: () => void }
);

export const FileActions = observer(
  ({
    model,
    canToggleSource,
  }: {
    model: FilesPageVM;
    canToggleSource: boolean;
  }) => {
    const { closeFileActions: close } = model;
    const link = model.fileUrl();
    const fileContent =
      !model.isImageFile &&
      !model.isFileContentLoading &&
      !model.fileContentErrorMessage
        ? model.fileContent
        : null;
    const copy = (
      key: MessageKey,
      icon: ReactNode,
      value: string | null | undefined,
    ): FileAction => ({
      key,
      icon,
      run:
        value == null
          ? undefined
          : () => void model.clipboard.copy(() => value),
    });
    const actions: FileAction[] = [
      copy('diff.copyPath', <CopyPathIcon />, model.selectedFilePath),
      copy('diff.copyName', <CopyNameIcon />, model.selectedFileName),
      copy('diff.copyContents', <CopyContentIcon />, fileContent),
      copy('pipelines.copyLink', <Link />, link),
    ];
    if (link) {
      actions.push({
        key:
          model.provider === 'gitlab'
            ? 'common.openInGitLab'
            : 'forge.openOnProvider',
        icon: <ArrowUpRightFromSquare />,
        href: link,
      });
    }
    if (canToggleSource) {
      actions.push({
        key: model.showMarkdownSource
          ? 'files.showPreview'
          : 'files.showSource',
        icon: model.showMarkdownSource ? <Eye /> : <Code />,
        run: model.toggleMarkdownSource,
      });
    }
    const { status } = model.clipboard;
    const label = t('files.fileActions');
    const renderActions = (mobile: boolean) =>
      actions.map((action) => {
        const name = t(action.key);
        const children = (
          <>
            <span aria-hidden className="shrink-0 [&>svg]:size-4">
              {action.icon}
            </span>
            {mobile && name}
          </>
        );
        const props = {
          className: mobile ? menuItem : inlineItem,
          'aria-label': mobile ? undefined : name,
          title: mobile ? undefined : name,
        };
        return (
          <li key={action.key}>
            {'href' in action ? (
              <a
                {...props}
                href={action.href}
                target="_blank"
                rel="noreferrer"
                onClick={mobile ? close : undefined}
              >
                {children}
              </a>
            ) : (
              <button
                {...props}
                type="button"
                disabled={!action.run}
                onClick={() => {
                  action.run?.();
                  if (mobile) close();
                }}
              >
                {children}
              </button>
            )}
          </li>
        );
      });

    return (
      <>
        <span className="text-fg-muted text-xs" role="status">
          {status === 'copied' && t('files.copied')}
          {status === 'failed' && t('files.copyFailed')}
        </span>
        <ul
          aria-label={label}
          className="hidden flex-wrap items-center gap-2 md:flex"
        >
          {renderActions(false)}
        </ul>
        <details
          className="relative shrink-0 md:hidden"
          ref={model.fileActionsMenu}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              event.currentTarget.open = false;
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !event.currentTarget.open) return;
            event.stopPropagation();
            close();
          }}
        >
          <summary
            aria-label={label}
            className="grid size-11 cursor-pointer list-none place-items-center rounded-md focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden"
            ref={model.fileActionsTrigger}
            title={label}
          >
            <span
              className="glass-control grid size-8 place-items-center rounded-md"
              aria-hidden
            >
              <EllipsisVertical className="size-4" />
            </span>
          </summary>
          <ul className="absolute end-0 top-full z-20 mt-1 w-max max-w-[80vw] rounded-lg border border-border-default bg-canvas-default p-1 text-fg-default text-xs shadow-lg">
            {renderActions(true)}
          </ul>
        </details>
      </>
    );
  },
);
