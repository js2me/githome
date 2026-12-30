import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  repositoryGroupId,
  upsertRepositoryGroup,
} from '@/features/workspace-navigation/model/repository-nav-group';
import type { ToolScope } from '@/shared/api/gitlab/endpoints/administration/tools';
import { validateAvatar } from '@/shared/api/gitlab/endpoints/projects/avatar/file';
import {
  type AvatarSnapshot,
  loadAvatar,
  updateAvatar,
} from '@/shared/api/gitlab/endpoints/projects/avatar/write';
import { refreshAvatar } from '@/shared/api/gitlab/queries/projects/avatar';
import { refreshProjectDirectory } from '@/shared/api/gitlab/queries/projects/cache';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { NavTreeStore } from '@/shared/lib/navigation/nav-tree';
import type { ResourcePrompt, ResourceTask } from '../../model/tools';

async function checkImage(file: File) {
  const format = await validateAvatar(file);
  const url = URL.createObjectURL(file);
  try {
    const preview = new Image();
    preview.src = url;
    await preview.decode();
  } catch {
    // GitLab accepts TIFF, but most browsers have no TIFF decoder.
    if (format !== 'tiff') throw new LocalizedError('resourceAvatar.invalid');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class AvatarEditor {
  @observableRef accessor current: AvatarSnapshot | undefined;
  @observableRef accessor file: File | undefined;
  @observable accessor invalidSelection = false;
  @observable accessor message: 'saved' | 'removed' | 'verify' | undefined;

  constructor(
    private scope: ToolScope,
    private tree: NavTreeStore,
    private run: (
      kind: ResourceTask,
      task: () => Promise<void>,
    ) => Promise<void>,
    private ask: (prompt: ResourcePrompt) => void,
  ) {}

  @actionBound refresh() {
    return this.run('read', async () => {
      this.invalidSelection = false;
      const current = await loadAvatar(this.scope);
      this.scope.signal.throwIfAborted();
      runInAction(() => {
        this.current = current;
        this.message = undefined;
      });
    });
  }

  @actionBound choose(files?: FileList) {
    const file = files?.[0];
    return this.run('read', async () => {
      this.message = undefined;
      this.invalidSelection = !!files;
      this.file = undefined;
      if (files && files.length !== 1)
        throw new LocalizedError('resourceAvatar.one');
      if (!file) return;
      await checkImage(file);
      this.scope.signal.throwIfAborted();
      runInAction(() => {
        this.invalidSelection = false;
        this.file = file;
      });
    });
  }

  @actionBound submit() {
    const { file, current } = this;
    if (!current || !file) return;
    if (!current.image || current.repository) return this.save(current, file);
    this.ask({
      title: t('resourceAvatar.replace'),
      label: t('resourceAvatar.replace'),
      message: t('resourceAvatar.replaceHint', {
        path: this.scope.resource.fullPath,
        file: file.name,
      }),
      run: () => void this.save(current, file),
    });
  }

  @actionBound remove() {
    const { current } = this;
    if (!current?.image || current.repository || this.file) return;
    this.ask({
      title: t('resourceAvatar.remove'),
      label: t('resourceAvatar.remove'),
      message: t(
        this.scope.resource.kind === 'projects'
          ? 'resourceAvatar.removeProjectHint'
          : 'resourceAvatar.removeHint',
        {
          path: this.scope.resource.fullPath,
        },
      ),
      danger: true,
      run: () => void this.save(current, null),
    });
  }

  private save(current: AvatarSnapshot, file: File | null) {
    if (current !== this.current || file !== (this.file ?? null)) return;
    return this.run('write', async () => {
      this.invalidSelection = false;
      const { connection, resource, signal } = this.scope;
      const saved = await updateAvatar(this.scope, current, file);
      refreshAvatar(connection, resource, saved);
      refreshProjectDirectory(connection);
      signal.throwIfAborted();
      runInAction(() => {
        this.current = saved;
        this.file = undefined;
        this.message = saved ? (file ? 'saved' : 'removed') : 'verify';
        if (saved && resource.kind === 'projects') {
          const id = repositoryGroupId(connection.id, resource.id);
          if (this.tree.groups.some((group) => group.id === id))
            upsertRepositoryGroup(
              this.tree,
              connection.id,
              resource.id,
              resource.fullPath,
              undefined,
              saved.address,
            );
        }
      });
    });
  }
}
