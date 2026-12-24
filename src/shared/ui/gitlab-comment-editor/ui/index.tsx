import { splitProps } from 'solid-js';
import { useGitLabConnection } from '@/shared/ui/gitlab-connection-provider/ui';
import type { GitlabCommentEditorProps } from '../model/vm';
import { Editor } from './components/editor';
import './editor.css';
export const GitlabCommentEditor = (_props: GitlabCommentEditorProps) => {
  const connection = useGitLabConnection();
  const [, textareaProps] = splitProps(_props, [
    'inputRef',
    'onTextareaRef',
    'onChange',
    'onInput',
    'onPaste',
    'onSubmitShortcut',
    'projectId',
    'wrapperClassName',
    'editorClassName',
    'localAttachments',
    'footer',
  ]);
  return (
    <Editor
      connection={connection()}
      inputRef={_props.inputRef}
      onTextareaRef={_props.onTextareaRef}
      onChange={_props.onChange}
      onInput={_props.onInput}
      onPaste={_props.onPaste}
      projectId={_props.projectId}
      wrapperClassName={_props.wrapperClassName}
      editorClassName={_props.editorClassName}
      localAttachments={_props.localAttachments}
      footer={_props.footer}
      textareaProps={
        _props.onSubmitShortcut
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
                if (!event.repeat) _props.onSubmitShortcut?.();
              },
            }
          : textareaProps
      }
    />
  );
};
