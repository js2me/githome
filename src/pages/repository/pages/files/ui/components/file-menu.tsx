import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  ArrowDownToLine,
  ArrowUpRightFromSquare,
  ArrowUpToLine,
  ClockArrowRotateLeft,
  Code,
  EllipsisVertical,
  Eye,
  FileCode,
  Link,
  Lock,
  PencilToLine,
  Person,
  Printer,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { canPrintMarkdown, printMarkdown } from '../../model/previews/print';
import './previews/markdown.css';
import type { RemoteMode } from '../../model/remote/operations';
import { FilesPageVM } from '../../model/vm';

export const FileMenu = (props: { canToggleSource: boolean }) => {
  const model = useViewModel(FilesPageVM);
  const [open, setOpen] = createSignal(false);
  const [printFailed, setPrintFailed] = createSignal(false);
  let trigger: HTMLButtonElement;
  const close = () => setOpen(false);
  const run = (mode?: RemoteMode) => {
    close();
    trigger.focus({ preventScroll: true });
    if (mode) model.operations.open(mode);
    else model.toggleFileSource();
  };
  return (
    <Popup isOpen={open()} onClose={close}>
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => {
              trigger = element;
              bindElement(element, () => ref);
            }}
            aria-label={t('files.fileActions')}
            title={t('files.fileActions')}
            class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
            aria-haspopup="dialog"
            aria-expanded={open()}
            onClick={() => setOpen(!open())}
          >
            <EllipsisVertical aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        ariaLabel={t('files.fileActions')}
        className="repository-file-menu w-max overflow-auto p-1!"
        floating
      >
        <Show when={props.canToggleSource}>
          <button type="button" onClick={() => run()}>
            {model.showFileSource ? (
              <Eye aria-hidden="true" />
            ) : (
              <Code aria-hidden="true" />
            )}
            {model.fileViewAction}
          </button>
        </Show>
        <Show when={model.connection}>
          <Show when={model.canCopyPermalink}>
            <button
              type="button"
              aria-keyshortcuts="Y"
              onClick={() => {
                close();
                trigger.focus({ preventScroll: true });
                void model.copyPermalink();
              }}
            >
              <Link aria-hidden="true" />
              {t('files.copyPermalink')}
              <kbd class="ms-auto rounded border border-border-default px-1 text-fg-muted text-xs">
                Y
              </kbd>
            </button>
          </Show>
          <button type="button" onClick={() => run('history')}>
            <ClockArrowRotateLeft aria-hidden="true" />
            {t('files.history')}
          </button>
          <Show when={model.defaultBranch && model.projectPath}>
            <button type="button" data-file-locks onClick={() => run('locks')}>
              <Lock aria-hidden="true" />
              {t('files.locks')}
            </button>
          </Show>
          <Show
            when={
              model.fileContent !== null &&
              !model.lfsFile &&
              !model.fileContent.includes('\0') &&
              !model.fileContentStatus
            }
          >
            <button type="button" data-file-blame onClick={() => run('blame')}>
              <Person aria-hidden="true" />
              {t('files.blame')}
            </button>
          </Show>
          <button type="button" onClick={() => run('download')}>
            <ArrowDownToLine aria-hidden="true" />
            {t('files.download')}
          </button>
        </Show>
        <Show
          when={
            model.isMarkdownFile &&
            !model.isFileContentLoading &&
            !model.fileContentStatus &&
            !model.lfsFile &&
            model.fileContent?.trim() &&
            canPrintMarkdown()
          }
        >
          <button
            type="button"
            data-print-markdown
            onClick={() => {
              const text = model.fileContent;
              if (!text) return;
              setPrintFailed(false);
              close();
              trigger.focus({ preventScroll: true });
              if (!printMarkdown(text)) {
                setPrintFailed(true);
                setOpen(true);
              }
            }}
          >
            <Printer aria-hidden="true" />
            {t('files.printPdf')}
          </button>
          <Show when={printFailed()}>
            <p class="gh-error p-2" role="alert">
              {t('files.printFailed')}
            </p>
          </Show>
        </Show>
        <Show when={model.fileUrl()}>
          {(url) => (
            <a href={url()} target="_blank" rel="noreferrer" onClick={close}>
              <ArrowUpRightFromSquare aria-hidden="true" />
              {t('forge.openOnProvider')}
            </a>
          )}
        </Show>
        <Show when={model.connection && model.operations.canWrite}>
          <hr />
          <Show when={!model.lfsFile}>
            <button type="button" onClick={() => run('move')}>
              <PencilToLine aria-hidden="true" />
              {t('files.move')}
            </button>
          </Show>
          <button type="button" onClick={() => run('replace')}>
            <ArrowUpToLine aria-hidden="true" />
            {t('files.replace')}
          </button>
          <button type="button" onClick={() => run('chmod')}>
            <FileCode aria-hidden="true" />
            {t('files.chmod')}
          </button>
          <hr />
          <button
            type="button"
            class="text-danger-fg"
            onClick={() => run('delete')}
          >
            <TrashBin aria-hidden="true" />
            {t('files.delete')}
          </button>
        </Show>
      </Popup.Panel>
    </Popup>
  );
};
