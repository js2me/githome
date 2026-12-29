import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, type JSX, Show } from 'solid-js';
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
import { fileModes, readModes } from '../../model/remote/operations';
import { FilesPageVM } from '../../model/vm';
export const FileActions = (props: { canToggleSource: boolean }) => {
  const model = useViewModel(FilesPageVM);

  const fileContent = () =>
    !model.isImageFile &&
    !model.isFileContentLoading &&
    !model.fileContentStatus
      ? model.fileContent
      : null;
  const copy = (
    key: MessageKey,
    icon: JSX.Element,
    read: () => string | null | undefined,
  ) => ({
    id: key,
    label: <span class="first-letter:uppercase">{t(key)}</span>,
    icon,
    get onSelect() {
      const value = read();
      return value == null
        ? undefined
        : () => void model.clipboard.copy(() => value);
    },
  });
  const pathAction = copy(
    'diff.copyPath',
    <CopyPathIcon />,
    () => model.selectedFilePath,
  );
  const copyActions = [
    pathAction,
    copy('diff.copyName', <CopyNameIcon />, () => model.selectedFileName),
    copy('diff.copyContents', <CopyContentIcon />, fileContent),
  ];
  const providerUrl = createMemo(() => model.fileUrl());
  const providerAction: SelectOption = {
    id: 'open-on-provider',
    get label() {
      return t('forge.openOnProvider');
    },
    icon: <ArrowUpRightFromSquare />,
    get href() {
      return providerUrl() ?? '';
    },
    target: '_blank',
    separatorBefore: true,
  };
  const sourceAction: SelectOption = {
    id: 'toggle-markdown',
    get label() {
      return t(
        model.showMarkdownSource ? 'files.showPreview' : 'files.showSource',
      );
    },
    icon: <>{model.showMarkdownSource ? <Eye /> : <Code />}</>,
    onSelect: model.toggleMarkdownSource,
    get separatorBefore() {
      return !providerUrl();
    },
  };
  return (
    <Show
      when={JSON.stringify([
        model.sourceConnection?.id,
        model.projectPath,
        model.ref,
        model.selectedFilePath,
      ])}
      keyed
    >
      <Select
        className="repository-file-select"
        menuLabel={t('files.fileActions')}
        options={[
          ...copyActions,
          ...(model.connection
            ? [
                ...readModes,
                ...(model.operations.canWrite ? fileModes : []),
              ].map((mode) => ({
                id: mode,
                label: t(`files.${mode}`),
                separatorBefore:
                  mode === 'history' || mode === 'edit' || mode === 'delete',
                onSelect: () => model.operations.open(mode),
              }))
            : []),
          ...(providerUrl() ? [providerAction] : []),
          ...(props.canToggleSource ? [sourceAction] : []),
        ]}
        primaryAction={{
          label: t('files.copy'),
          ariaLabel: t('diff.copyPath'),
          icon: <Copy />,
          onSelect: pathAction.onSelect,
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
    </Show>
  );
};
