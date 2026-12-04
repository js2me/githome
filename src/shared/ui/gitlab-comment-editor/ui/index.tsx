import { useGitLabConnection } from '@/shared/ui/gitlab-connection-provider/ui';
import type { GitlabCommentEditorProps } from '../model/vm';
import { Editor } from './components/editor';
import './editor.css';

export const GitlabCommentEditor = ({
  inputRef,
  onTextareaRef,
  onChange,
  onInput,
  onPaste,
  onSubmitShortcut,
  projectId,
  wrapperClassName,
  editorClassName,
  localAttachments,
  footer,
  ...textareaProps
}: GitlabCommentEditorProps) => (
  <Editor
    connection={useGitLabConnection()}
    inputRef={inputRef}
    onTextareaRef={onTextareaRef}
    onChange={onChange}
    onInput={onInput}
    onPaste={onPaste}
    projectId={projectId}
    wrapperClassName={wrapperClassName}
    editorClassName={editorClassName}
    localAttachments={localAttachments}
    footer={footer}
    textareaProps={
      onSubmitShortcut
        ? {
            ...textareaProps,
            onKeyDown: (event) => {
              textareaProps.onKeyDown?.(event);
              if (
                event.defaultPrevented ||
                event.key !== 'Enter' ||
                !event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                event.shiftKey ||
                event.nativeEvent.isComposing
              ) {
                return;
              }
              event.preventDefault();
              if (!event.repeat) onSubmitShortcut();
            },
          }
        : textareaProps
    }
  />
);
