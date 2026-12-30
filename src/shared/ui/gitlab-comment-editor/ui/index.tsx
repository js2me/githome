import { splitProps } from 'solid-js';
import { useGitLabConnection } from '@/shared/ui/gitlab-connection-provider/ui';
import type { GitlabCommentEditorProps } from '../model/vm';
import { Editor } from './components/editor';
import './editor.css';
export const GitlabCommentEditor = (props: GitlabCommentEditorProps) => {
  const connection = useGitLabConnection();
  const [, textareaProps] = splitProps(props, [
    'inputRef',
    'onTextareaRef',
    'onChange',
    'onInput',
    'onPaste',
    'onSubmitShortcut',
    'onUploadPending',
    'bindUploadsToProject',
    'projectId',
    'wrapperClassName',
    'editorClassName',
    'localAttachments',
    'toolbarEnd',
    'footer',
  ]);
  return (
    <Editor
      connection={connection()}
      inputRef={props.inputRef}
      onTextareaRef={props.onTextareaRef}
      onChange={props.onChange}
      onInput={props.onInput}
      onPaste={props.onPaste}
      onUploadPending={props.onUploadPending}
      bindUploadsToProject={props.bindUploadsToProject}
      projectId={props.projectId}
      wrapperClassName={props.wrapperClassName}
      editorClassName={props.editorClassName}
      localAttachments={props.localAttachments}
      toolbarEnd={props.toolbarEnd}
      footer={props.footer}
      textareaProps={
        props.onSubmitShortcut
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
                  event.isComposing
                ) {
                  return;
                }
                event.preventDefault();
                if (!event.repeat) props.onSubmitShortcut?.();
              },
            }
          : textareaProps
      }
    />
  );
};
