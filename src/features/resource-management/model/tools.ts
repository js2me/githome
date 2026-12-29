import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { projectImportStatus } from '@/shared/api/gitlab/endpoints/administration/import';
import {
  getPullMirror,
  type PullMirror,
  savePullMirror,
  syncPullMirror,
} from '@/shared/api/gitlab/endpoints/administration/pull';
import {
  addMirror,
  changeMirror,
  downloadExport,
  exportStatus,
  listMirrors,
  type Mirror,
  type MirrorAction,
  startExport,
  type ToolScope,
} from '@/shared/api/gitlab/endpoints/administration/tools';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
export class ResourceTools {
  @observableRef accessor mirrors: Mirror[] = [];
  @observableRef accessor pull: PullMirror | null | undefined;
  @observable accessor message = '';
  @observable accessor publicKey = '';
  constructor(
    private scope: ToolScope,
    private run: (task: () => Promise<void>) => Promise<void>,
  ) {}
  private notify(value: string) {
    runInAction(() => {
      this.message = value;
    });
  }
  @actionBound checkImport() {
    return this.run(async () => {
      this.notify(
        await projectImportStatus(
          this.scope.connection,
          this.scope.resource.id,
          this.scope.signal,
        ),
      );
    });
  }
  private async loadPull() {
    const data = await getPullMirror(this.scope);
    runInAction(() => {
      this.pull = data;
    });
  }
  @actionBound refreshPull() {
    this.message = '';
    return this.safe(() => this.loadPull());
  }
  @actionBound updatePull(form: FormData) {
    if (
      !window.confirm(
        t('management.confirmPull', { path: this.scope.resource.fullPath }),
      )
    )
      return;
    this.message = '';
    return this.safe(async () => {
      await savePullMirror(this.scope, form);
      this.notify(t('common.updated'));
      await this.loadPull();
    });
  }
  @actionBound syncPull(force: boolean) {
    if (
      !window.confirm(
        t('management.confirmPull', { path: this.scope.resource.fullPath }),
      )
    )
      return;
    this.message = '';
    return this.safe(async () => {
      await syncPullMirror(this.scope, force);
      this.notify(t('common.updated'));
      await this.loadPull();
    });
  }
  @actionBound check() {
    return this.run(async () => {
      const status = await exportStatus(this.scope);
      this.notify(
        status
          ? t('management.status', { status })
          : t('management.groupExport'),
      );
    });
  }
  @actionBound start() {
    return this.run(async () => {
      await startExport(this.scope);
      this.notify(t('management.accepted'));
    });
  }
  @actionBound download() {
    return this.run(async () => {
      const blob = await downloadExport(this.scope);
      this.scope.signal.throwIfAborted();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${this.scope.resource.path}-export.tar.gz`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      this.notify(t('management.downloadStarted'));
    });
  }
  private async reload() {
    const mirrors = await listMirrors(this.scope);
    runInAction(() => {
      this.mirrors = mirrors;
    });
  }
  private safe(task: () => Promise<void>) {
    return this.run(async () => {
      try {
        await task();
      } catch (error) {
        if (
          error instanceof LocalizedError &&
          [
            'management.invalidMirror',
            'management.pullUrl',
            'management.regex',
          ].includes(error.key)
        )
          throw error;
        if (error instanceof GitLabApiError)
          throw new LocalizedError('gitlab.apiError', { status: error.status });
        throw new LocalizedError('management.mirrorError');
      }
    });
  }
  @actionBound refresh() {
    this.message = '';
    return this.safe(() => this.reload());
  }
  @actionBound create(form: FormData) {
    this.message = '';
    return this.safe(async () => {
      await addMirror(this.scope, form);
      this.notify(t('management.disabledMirror'));
      await this.reload();
    });
  }
  @actionBound change(mirror: Mirror, action: MirrorAction) {
    if (
      action !== 'publicKey' &&
      !window.confirm(
        t('management.confirmMirror', {
          action: t(`management.${action}`),
          id: mirror.id,
          host: mirror.host,
        }),
      )
    )
      return;
    this.message = '';
    this.publicKey = '';
    return this.safe(async () => {
      const key = await changeMirror(this.scope, mirror, action);
      if (key) {
        runInAction(() => {
          this.publicKey = key;
        });
        return;
      }
      this.notify(t('common.updated'));
      await this.reload();
    });
  }
}
