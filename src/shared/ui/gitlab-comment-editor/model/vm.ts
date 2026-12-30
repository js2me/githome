import { actionBound, computed, observable, runInAction } from '@xmob/core';
import type { ComponentProps, JSX } from 'solid-js';
import { createRef } from 'yummies/mobx';
import { gitlabApi } from '@/shared/api/gitlab';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { resolveMarkdownUpload } from '@/shared/lib/gitlab/markdown/project-upload';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  insertMarkdownAtSelection,
  insertMarkdownCode,
  insertMarkdownLink,
  type MarkdownSelection,
  prefixMarkdownLines,
  wrapMarkdownSelection,
} from '@/shared/lib/markdown/insert-markdown-at-selection';
import type {
  ElementEvent,
  ElementRef,
  InputChange,
} from '@/shared/lib/solid/dom';
import { VM } from '@/shared/lib/view-models/vm';

type TextareaProps = Omit<
  ComponentProps<'textarea'>,
  | 'onChange'
  | 'onInput'
  | 'onPaste'
  | 'value'
  | 'defaultValue'
  | 'style'
  | 'onKeyDown'
> & {
  className?: string;
  style?: JSX.CSSProperties;
  onKeyDown?: JSX.EventHandler<HTMLTextAreaElement, KeyboardEvent>;
  value?: string;
  defaultValue?: string;
};
interface EditorOptions {
  inputRef?: {
    readonly current: HTMLTextAreaElement | null;
  };
  onTextareaRef?: ElementRef<HTMLTextAreaElement>;
  onChange?: (value: string) => void;
  onInput?: () => void;
  onPaste?: (event: ElementEvent<ClipboardEvent, HTMLTextAreaElement>) => void;
  onSubmitShortcut?: () => void;
  onUploadPending?: (pending: boolean) => void;
  bindUploadsToProject?: boolean;
  projectId?: number | null;
  wrapperClassName?: string;
  editorClassName?: string;
  localAttachments?: {
    label: string;
    accept: string;
    onSelect: (files: File[]) => void;
  };
  toolbarEnd?: JSX.Element;
  footer?: JSX.Element;
}
export type GitlabCommentEditorProps = TextareaProps & EditorOptions;
interface EditorPayload extends EditorOptions {
  connection: GitLabConnection | null;
  textareaProps: TextareaProps;
}
const markdownCommands = {
  bold: (selection: MarkdownSelection) =>
    wrapMarkdownSelection(selection, '**', '**'),
  italic: (selection: MarkdownSelection) =>
    wrapMarkdownSelection(selection, '_', '_'),
  strikethrough: (selection: MarkdownSelection) =>
    wrapMarkdownSelection(selection, '~~', '~~'),
  quote: (selection: MarkdownSelection) => prefixMarkdownLines(selection, '> '),
  code: insertMarkdownCode,
  link: insertMarkdownLink,
  list: (selection: MarkdownSelection) => prefixMarkdownLines(selection, '- '),
  orderedList: (selection: MarkdownSelection) =>
    prefixMarkdownLines(selection, '1. '),
};
export class GitlabCommentEditorVM extends VM<EditorPayload> {
  private readonly internalTextarea = createRef<HTMLTextAreaElement>();
  readonly fileInput = createRef<HTMLInputElement>();
  @observable
  accessor isUploadingImage = false;
  @observable
  private accessor uploadErrorValue: Error | null = null;
  willUnmount() {
    // A collapsed thread keeps its form while the editor aborts its upload.
    if (this.isUploadingImage) this.payload.onUploadPending?.(false);
  }
  get uploadError() {
    return this.uploadErrorValue?.message ?? null;
  }
  get textareaRef() {
    return this.payload.inputRef ?? this.internalTextarea;
  }
  @computed
  get toolbarDisabled() {
    return this.payload.textareaProps.disabled || this.isUploadingImage;
  }
  @computed
  get canUploadImage() {
    return (
      !this.toolbarDisabled &&
      !!this.payload.connection &&
      !!this.payload.projectId
    );
  }
  private notifyValueChange(value: string) {
    this.payload.onChange?.(value);
    this.payload.onInput?.();
  }
  @actionBound
  changeText(event: InputChange<HTMLTextAreaElement>) {
    this.notifyValueChange(event.currentTarget.value);
  }
  private applySelection(
    textarea: HTMLTextAreaElement,
    result: MarkdownSelection,
    focus: boolean,
  ) {
    textarea.value = result.value;
    textarea.setSelectionRange(result.selectionStart, result.selectionEnd);
    this.notifyValueChange(result.value);
    if (focus) textarea.focus();
  }
  @actionBound
  formatSelection(command: keyof typeof markdownCommands) {
    const textarea = this.textareaRef.current;
    if (!textarea || this.toolbarDisabled) return;
    this.applySelection(textarea, markdownCommands[command](textarea), true);
  }
  @actionBound
  openFilePicker() {
    if (
      this.payload.localAttachments
        ? !this.toolbarDisabled
        : this.canUploadImage
    )
      this.fileInput.current?.click();
  }
  @actionBound
  selectAttachment(event: InputChange<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    const { localAttachments } = this.payload;
    if (localAttachments) localAttachments.onSelect(files);
    else if (this.canUploadImage) void this.uploadImage(files[0], 'picker');
  }
  @actionBound
  paste(event: ElementEvent<ClipboardEvent, HTMLTextAreaElement>) {
    this.payload.onPaste?.(event);
    if (event.defaultPrevented) return;
    const { localAttachments } = this.payload;
    if (localAttachments) {
      if (!event.clipboardData) return;
      const files = Array.from(event.clipboardData.files);
      if (!files.length) {
        for (const item of event.clipboardData.items) {
          const file = item.kind === 'file' && item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length) {
        event.preventDefault();
        localAttachments.onSelect(files);
      }
      return;
    }
    if (!this.payload.connection || !this.payload.projectId) return;
    for (const item of Array.from(event.clipboardData?.items ?? [])) {
      const image = item.type.startsWith('image/') && item.getAsFile();
      if (image) {
        event.preventDefault();
        if (this.canUploadImage) void this.uploadImage(image, 'clipboard');
        return;
      }
    }
  }
  private async uploadImage(image: File, source: 'picker' | 'clipboard') {
    const textarea = this.textareaRef.current;
    const { connection, projectId, onUploadPending, bindUploadsToProject } =
      this.payload;
    if (!textarea || !connection || !projectId) return;
    const { selectionStart, selectionEnd, value } = textarea;
    const signal = this.unmountSignal;
    const fromPicker = source === 'picker';
    const tracked = fromPicker || !!onUploadPending;
    if (tracked) {
      this.isUploadingImage = true;
      this.uploadErrorValue = null;
      onUploadPending?.(true);
    }
    const isCurrent = () =>
      !signal.aborted &&
      this.textareaRef.current === textarea &&
      this.payload.projectId === projectId &&
      this.payload.connection === connection;
    try {
      const upload = await gitlabApi.uploadProjectMarkdown(
        connection,
        projectId,
        image,
        signal,
      );
      if (isCurrent()) {
        // An MR can still change its target project after the upload completed.
        const scoped =
          bindUploadsToProject && upload.url
            ? resolveMarkdownUpload(upload.url, connection.gitlabUrl, {
                projectId,
                projectPath: '',
              })
            : undefined;
        const markdown = scoped
          ? upload.markdown.replace(`(${upload.url})`, () => `(${scoped.web})`)
          : upload.markdown;
        const result = insertMarkdownAtSelection(
          textarea.value === value
            ? { value, selectionStart, selectionEnd }
            : textarea,
          markdown,
        );
        this.applySelection(textarea, result, fromPicker);
      }
    } catch (error) {
      if (tracked && isCurrent()) {
        runInAction(() => {
          this.uploadErrorValue =
            error instanceof Error
              ? error
              : new LocalizedError('diff.couldNotLoadTheImage');
        });
      }
    } finally {
      if (tracked && !signal.aborted) {
        runInAction(() => {
          this.isUploadingImage = false;
          onUploadPending?.(false);
        });
      }
    }
  }
}
