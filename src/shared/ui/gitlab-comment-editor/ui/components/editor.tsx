import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, type JSX, splitProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  Bold,
  Code,
  Italic,
  Link,
  ListOl,
  ListUl,
  Paperclip,
  Picture,
  QuoteOpen,
  Strikethrough,
} from '@/shared/lib/solid/icons';
import { GitlabCommentEditorVM } from '../../model/vm';

const toolbarButtons = [
  ['bold', 'common.bold', Bold],
  ['italic', 'common.italic', Italic],
  ['strikethrough', 'common.strikethrough', Strikethrough],
  ['quote', 'common.quote', QuoteOpen],
  ['code', 'common.code', Code],
  ['link', 'review.link', Link],
  ['list', 'common.bulletedList', ListUl],
  ['orderedList', 'common.numberedList', ListOl],
] as const;
const buttonClassName =
  'inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-[var(--glass-hover)] hover:text-fg-default disabled:cursor-not-allowed disabled:opacity-40';
export const Editor = withPropsViewModel(GitlabCommentEditorVM, (props) => {
  const model = props.model;
  const [, attributes] = splitProps(props.textareaProps, [
    'value',
    'defaultValue',
    'disabled',
    'className',
    'rows',
    'style',
  ]);
  const FileIcon = props.localAttachments ? Paperclip : Picture;
  const fileLabel = () => props.localAttachments?.label ?? t('common.image');
  return (
    <div class={props.wrapperClassName}>
      <div
        class={cn(
          'glass-input overflow-hidden rounded-xl',
          props.textareaProps.disabled && 'opacity-60',
          props.editorClassName,
        )}
      >
        <div
          class="flex flex-wrap items-center gap-0.5 border-[var(--glass-border)] border-b bg-[var(--glass-surface)] px-2 py-1.5"
          data-comment-editor-toolbar
        >
          {!props.localAttachments && (
            <For each={toolbarButtons}>
              {([command, titleKey, Icon]) => (
                <button
                  class={buttonClassName}
                  type="button"
                  title={t(titleKey)}
                  aria-label={t(titleKey)}
                  disabled={model.toolbarDisabled}
                  onClick={() => model.formatSelection(command)}
                >
                  <Icon width={14} height={14} />
                </button>
              )}
            </For>
          )}
          <button
            class={buttonClassName}
            type="button"
            title={fileLabel()}
            aria-label={fileLabel()}
            disabled={
              props.localAttachments
                ? model.toolbarDisabled
                : !model.canUploadImage
            }
            onClick={model.openFilePicker}
          >
            <FileIcon width={14} height={14} />
          </button>
          <input
            ref={(element) => bindElement(element, () => model.fileInput)}
            type="file"
            accept={props.localAttachments?.accept ?? 'image/*'}
            multiple={Boolean(props.localAttachments)}
            class="hidden"
            onChange={model.selectAttachment}
          />
          {props.toolbarEnd}
        </div>
        {model.isUploadingImage && (
          <div class="px-3 pt-2 text-[13px] text-slate-500 dark:text-slate-400">
            {t('common.loadingImage')}
          </div>
        )}
        {model.uploadError && (
          <div class="px-3 pt-2 text-[13px] text-red-700 dark:text-red-300">
            {model.uploadError}
          </div>
        )}
        <textarea
          {...attributes}
          ref={(element) => {
            // Initialize an uncontrolled draft once, preserving native form reset.
            element.defaultValue = props.textareaProps.defaultValue ?? '';
            bindElement(
              element,
              () => props.onTextareaRef ?? model.textareaRef,
            );
          }}
          class={cn(
            'gitlab-comment-editor-input min-h-[72px] w-full resize-y border-0 bg-transparent px-3 py-2.5 text-fg-default outline-none disabled:cursor-not-allowed',
            props.textareaProps.className,
          )}
          rows={props.textareaProps.rows}
          style={
            {
              ...props.textareaProps.style,
              '--comment-editor-rows': props.textareaProps.rows ?? 2,
            } as JSX.CSSProperties
          }
          value={
            props.textareaProps.value ?? props.textareaProps.defaultValue ?? ''
          }
          disabled={props.textareaProps.disabled}
          onInput={model.changeText}
          onPaste={model.paste}
        />
        {props.footer}
      </div>
    </div>
  );
});
