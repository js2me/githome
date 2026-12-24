import { createMemo, For, type JSX } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  ArrowUpRightFromSquare,
  Code,
  Copy,
  Eye,
} from '@/shared/lib/solid/icons';
import { CopyContentIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-content-icon';
import { CopyNameIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-name-icon';
import { CopyPathIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-path-icon';
import type { SelectOption } from '@/shared/ui/select/model/vm';
import { Select } from '@/shared/ui/select/ui';
import type { FilesPageVM } from '../../model/vm';
export const FileActions = (props: {
  model: FilesPageVM;
  canToggleSource: boolean;
}) => {
  const model = props.model;
  const link = createMemo(() => model.fileUrl());
  const fileContent = () =>
    !model.isImageFile &&
    !model.isFileContentLoading &&
    !model.fileContentStatus
      ? model.fileContent
      : null;
  const copy = (
    key: MessageKey,
    icon: JSX.Element,
    value: string | null | undefined,
  ) => ({
    id: key,
    label: <span class="first-letter:uppercase">{t(key)}</span>,
    icon,
    onSelect:
      value == null ? undefined : () => void model.clipboard.copy(() => value),
  });
  const pathAction = createMemo(() =>
    copy('diff.copyPath', <CopyPathIcon />, model.selectedFilePath),
  );
  const canOpenOnProvider = createMemo(() =>
    Boolean(link() && model.provider !== 'gitlab'),
  );
  return (
    <>
      {(() => {
        const options: SelectOption[] = [
          pathAction(),
          copy('diff.copyName', <CopyNameIcon />, model.selectedFileName),
          copy('diff.copyContents', <CopyContentIcon />, fileContent()),
        ];
        if (link() && canOpenOnProvider()) {
          options.push({
            id: 'open-on-provider',
            label: t('forge.openOnProvider'),
            icon: <ArrowUpRightFromSquare />,
            href: link(),
            target: '_blank',
            separatorBefore: true,
          });
        }
        if (props.canToggleSource) {
          options.push({
            id: 'toggle-markdown',
            label: t(
              model.showMarkdownSource
                ? 'files.showPreview'
                : 'files.showSource',
            ),
            icon: model.showMarkdownSource ? <Eye /> : <Code />,
            onSelect: model.toggleMarkdownSource,
            separatorBefore: !canOpenOnProvider(),
          });
        }

        return (
          <For
            each={[
              JSON.stringify([
                model.sourceConnection?.id,
                model.projectPath,
                model.ref,
                model.selectedFilePath,
              ]),
            ]}
          >
            {() => (
              <Select
                className="repository-file-select"
                menuLabel={t('files.fileActions')}
                options={options}
                primaryAction={{
                  label: t('files.copy'),
                  ariaLabel: t('diff.copyPath'),
                  icon: <Copy />,
                  onSelect: pathAction().onSelect,
                }}
                openOnHover
                feedback={
                  model.clipboard.status === 'copied'
                    ? t('files.copied')
                    : model.clipboard.status === 'failed'
                      ? t('files.copyFailed')
                      : undefined
                }
              />
            )}
          </For>
        );
      })()}
    </>
  );
};
