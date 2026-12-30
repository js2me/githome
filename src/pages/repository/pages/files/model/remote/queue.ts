import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type { GitLabCommitDC } from '@/shared/api/gitlab/data-contracts';
import { commitInitial } from '@/shared/api/gitlab/endpoints/repository/initial/commit';
import { restoreEndings } from '@/shared/lib/diff/restore-endings';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { type EditMode, encodeUpload, fileAction } from './edit';
import type { FileEdit, RemoteRepository, Snapshot } from './repository';

export async function readEdits(
  mode: EditMode,
  data: FormData,
  previousPath: string,
  snapshot: Snapshot | undefined,
  signal: AbortSignal,
) {
  const path = data.has('path') ? String(data.get('path')) : previousPath;
  if (mode !== 'upload' && mode !== 'replace') {
    return [
      fileAction(
        mode,
        previousPath,
        path,
        String(data.get('content') ?? ''),
        snapshot,
      ),
    ];
  }
  const files = data.getAll('upload');
  if (!files.length || (mode === 'replace' && files.length !== 1))
    throw new LocalizedError('files.invalidPath');
  const actions: FileEdit[] = [];
  for (const file of files) {
    if (!(file instanceof File) || !file.name)
      throw new LocalizedError('files.invalidPath');
    const target =
      files.length > 1
        ? [path.replace(/\/$/, ''), file.name].filter(Boolean).join('/')
        : path;
    const content = await encodeUpload(file);
    signal.throwIfAborted();
    actions.push(fileAction(mode, previousPath, target, content, snapshot));
  }
  return actions;
}

export type StagedText = Extract<FileEdit, { content: string }>;

export function isStagedText(edit: FileEdit): edit is StagedText {
  return 'content' in edit && !edit.encoding;
}

export class CommitQueue {
  @observableRef accessor actions: FileEdit[] = [];
  @observable accessor message = '';
  @observable accessor branch = '';
  @observable accessor openRequest = false;
  @observable accessor sending = false;
  constructor(readonly base: string | null) {
    this.branch = base ?? 'main';
  }

  @actionBound setMessage(value: string) {
    this.message = value;
  }
  @actionBound setBranch(value: string) {
    this.branch = value;
    if (value === this.base) this.openRequest = false;
  }
  @actionBound setOpenRequest(value: boolean) {
    this.openRequest = value;
  }
  @actionBound add(edits: FileEdit[], data: FormData) {
    if (this.sending) return;
    const combined = [...this.actions, ...edits];
    const paths = new Set<string>();
    for (const item of combined) {
      const touched =
        item.action === 'move'
          ? [item.previous_path, item.file_path]
          : [item.file_path];
      for (const path of touched) {
        if (paths.has(path))
          throw new LocalizedError('files.duplicate', { path });
        paths.add(path);
      }
    }
    this.actions = combined;
    if (data.has('message')) this.message = String(data.get('message'));
    if (data.has('branch')) {
      this.branch = String(data.get('branch'));
      this.openRequest = data.has('openRequest');
    }
  }
  @actionBound updateText(item: StagedText, content: string) {
    const index = this.actions.indexOf(item);
    if (this.sending || index < 0 || !isStagedText(item))
      throw new LocalizedError('files.stagedChanged');
    // Keep the action, path and original last_commit_id together. A second
    // server read could silently change the revision this edit is based on.
    this.actions = this.actions.with(index, {
      ...item,
      content: restoreEndings(item.content, content),
    });
  }
  @actionBound remove(item: FileEdit) {
    if (!this.sending)
      this.actions = this.actions.filter((action) => action !== item);
  }
  @actionBound async submit(api: RemoteRepository, data: FormData) {
    if (this.sending || !this.actions.length)
      throw new LocalizedError('common.couldNotCompleteTheAction');
    this.message = String(data.get('message') ?? '');
    this.branch = String(data.get('branch') ?? '');
    const branch = this.branch.trim();
    const message = this.message.trim();
    if (!branch || !message) throw new LocalizedError('files.required');
    const actions = this.actions;
    this.sending = true;
    try {
      let result: GitLabCommitDC;
      if (this.base === null) {
        if (!actions.every((item) => item.action === 'create'))
          throw new LocalizedError('initial.changed');
        result = await commitInitial(api, branch, message, actions);
      } else {
        result = await api.commit(
          branch,
          message,
          actions,
          branch !== this.base ? this.base : undefined,
        );
      }
      if (!result?.id)
        throw new LocalizedError('common.couldNotCompleteTheAction');
      const last = actions.at(-1);
      runInAction(() => {
        this.actions = [];
        this.message = '';
        this.branch = this.base ?? 'main';
        this.openRequest = false;
      });
      return {
        nextBranch: branch,
        nextPath: last && last.action !== 'delete' ? last.file_path : null,
      };
    } finally {
      runInAction(() => {
        this.sending = false;
      });
    }
  }
}
