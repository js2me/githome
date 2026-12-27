import { actionBound, observable, runInAction } from '@xmob/core';
import { localError, unwrapLocal } from '@/features/local-copies/model/context';
import type { LocalCloningApi } from '@/shared/lib/local-copies/clone';
import { localCloningApi } from '@/shared/lib/local-copies/platform';

export class CloneDirectorySettings {
  @observable accessor directory: string | null = null;
  @observable accessor busy = false;
  @observable accessor error = '';

  get available() {
    return Boolean(localCloningApi());
  }

  @actionBound async load() {
    await this.run((api) => api.getDirectory(), true);
  }

  @actionBound async choose() {
    await this.run((api) => api.chooseDirectory(), false);
  }

  @actionBound private async run(
    read: (api: LocalCloningApi) => ReturnType<LocalCloningApi['getDirectory']>,
    updateOnNull: boolean,
  ) {
    const api = localCloningApi();
    if (!api || this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      const directory = unwrapLocal(await read(api));
      if (directory || updateOnNull)
        runInAction(() => {
          this.directory = directory;
        });
    } catch (error) {
      runInAction(() => {
        this.error = localError(error);
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
