import { expect, it, vi } from 'vitest';
import { gitlabApi } from '@/shared/api/gitlab';
import type { Globals } from '@/shared/model/globals';
import { GitlabCommentEditorVM } from './vm';

vi.mock('@/shared/api/gitlab', () => ({
  gitlabApi: { uploadProjectMarkdown: vi.fn() },
}));

it('unblocks a surviving reply form when collapsing the editor cancels an upload', async () => {
  const upload = Promise.withResolvers<never>();
  vi.mocked(gitlabApi.uploadProjectMarkdown).mockReturnValueOnce(
    upload.promise,
  );
  const onUploadPending = vi.fn();
  const onChange = vi.fn();
  const editor = new GitlabCommentEditorVM({} as Globals, {
    id: 'reply-editor',
    payload: {
      connection: { id: 'a', gitlabUrl: 'https://git.test', gitToken: 'test' },
      projectId: 77,
      textareaProps: {},
      inputRef: {
        current: { value: 'Keep this reply' } as HTMLTextAreaElement,
      },
      onUploadPending,
      onChange,
    },
  });
  editor.mount();
  editor.selectAttachment({
    currentTarget: {
      files: [new File(['mock'], 'shot.png', { type: 'image/png' })],
    },
  } as unknown as Parameters<GitlabCommentEditorVM['selectAttachment']>[0]);
  expect(onUploadPending.mock.calls).toEqual([[true]]);
  editor.unmount();
  expect(onUploadPending.mock.calls).toEqual([[true], [false]]);
  upload.reject(new DOMException('Canceled', 'AbortError'));
  await Promise.resolve();
  expect(onUploadPending).toHaveBeenCalledTimes(2);
  expect(onChange).not.toHaveBeenCalled();
});
