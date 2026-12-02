import { useGitLabConnection } from '@/shared/lib/gitlab/connection/connection-context';
import { Editor } from './editor';
import type { GitlabCommentEditorProps } from './model';

export const GitlabCommentEditor = ({
  inputRef,
  onTextareaRef,
  onChange,
  onInput,
  onPaste,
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
    textareaProps={textareaProps}
  />
);
