import { For, type JSX } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const FileActions = (_props: {
  model: FilesPageVM;
  canToggleSource: boolean;
}) => {
  const model = _props.model;
  const link = derived(() => model.fileUrl());
  const fileContent = derived(() =>
    !model.isImageFile &&
    !model.isFileContentLoading &&
    !model.fileContentStatus
      ? model.fileContent
      : null,
  );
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
  const pathAction = derived(() =>
    copy('diff.copyPath', <CopyPathIcon />, model.selectedFilePath),
  );
  const canOpenOnProvider = derived(() =>
    Boolean(link.value && model.provider !== 'gitlab'),
  );
  return (
    <>
      {(() => {
        const options: SelectOption[] = [
          pathAction.value,
          copy('diff.copyName', <CopyNameIcon />, model.selectedFileName),
          copy('diff.copyContents', <CopyContentIcon />, fileContent.value),
        ];
        if (link.value && canOpenOnProvider.value) {
          options.push({
            id: 'open-on-provider',
            label: t('forge.openOnProvider'),
            icon: <ArrowUpRightFromSquare />,
            href: link.value,
            target: '_blank',
            separatorBefore: true,
          });
        }
        if (_props.canToggleSource) {
          options.push({
            id: 'toggle-markdown',
            label: t(
              model.showMarkdownSource
                ? 'files.showPreview'
                : 'files.showSource',
            ),
            icon: model.showMarkdownSource ? <Eye /> : <Code />,
            onSelect: model.toggleMarkdownSource,
            separatorBefore: !canOpenOnProvider.value,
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
                  onSelect: pathAction.value.onSelect,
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
