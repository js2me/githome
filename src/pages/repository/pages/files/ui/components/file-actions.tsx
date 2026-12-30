import { useViewModel } from 'mobx-view-model-solid';
import { type JSX, Show } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { Code, Copy, Eye, Pencil } from '@/shared/lib/solid/icons';
import { CopyContentIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-content-icon';
import { CopyNameIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-name-icon';
import { CopyPathIcon } from '@/shared/ui/git-diff/ui/components/icons/copy-path-icon';
import { Select } from '@/shared/ui/select/ui';
import { FilesPageVM } from '../../model/vm';
import { FileMenu } from './file-menu';
import { FileRequests } from './remote/activity/file-requests';
export const FileActions = (props: { canToggleSource: boolean }) => {
  const model = useViewModel(FilesPageVM);

  const fileContent = () =>
    !model.isImageFile &&
    !model.lfsFile &&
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
      <FileRequests />
      <Show when={props.canToggleSource && fileContent() !== null}>
        <button
          type="button"
          title={model.fileViewAction}
          aria-label={model.fileViewAction}
          class="gh-btn gh-btn-sm gh-btn-quiet repository-header-action repository-preview-toggle"
          onClick={model.toggleFileSource}
        >
          {model.showFileSource ? (
            <Eye aria-hidden="true" />
          ) : (
            <Code aria-hidden="true" />
          )}
          <span class="repository-action-label">
            {t(model.showFileSource ? 'preview.view' : 'preview.source')}
          </span>
        </button>
      </Show>
      <Select
        className="repository-file-select"
        menuLabel={t('files.copy')}
        options={model.lfsFile ? copyActions.slice(0, 2) : copyActions}
        primaryAction={{
          label: <span class="repository-action-label">{t('files.copy')}</span>,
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
      <Show
        when={
          model.connection &&
          model.operations.canWrite &&
          !model.isImageFile &&
          !model.lfsFile &&
          !model.isFileContentLoading &&
          !model.fileContentStatus
        }
      >
        <button
          type="button"
          class="gh-btn gh-btn-sm repository-edit-file"
          title={t('files.edit')}
          aria-label={t('files.edit')}
          onClick={() => model.operations.open('edit')}
        >
          <Pencil aria-hidden="true" />
          <span class="repository-action-label">{t('review.edit')}</span>
        </button>
      </Show>
      <FileMenu canToggleSource={props.canToggleSource} />
    </Show>
  );
};
