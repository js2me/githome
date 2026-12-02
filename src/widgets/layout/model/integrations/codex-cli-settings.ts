import { actionBound, observable, observableRef, runInAction } from 'mobx';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import type { CodexStatus, GitHomeAiApi } from '@/shared/lib/ai/types';

type CodexStatusApi = Pick<GitHomeAiApi, 'status'>;

export class CodexCliSettings {
  @observableRef accessor status: CodexStatus | undefined;
  @observable accessor checking = false;
  @observable accessor failed = false;

  constructor(
    private readonly desktop: CodexStatusApi | undefined = globalThis.window
      ?.githomeAi,
  ) {}

  get available() {
    return Boolean(this.desktop);
  }

  get enabled() {
    return codexEnabledKey.value;
  }

  @actionBound
  setEnabled(enabled: boolean) {
    codexEnabledKey.value = enabled;
  }

  @actionBound
  async check() {
    if (!this.desktop || this.checking) return;
    this.checking = true;
    this.failed = false;
    try {
      const status = await this.desktop.status();
      runInAction(() => {
        this.status = status;
        this.failed = Boolean(status.installed && status.error);
      });
    } catch {
      runInAction(() => {
        this.status = undefined;
        this.failed = true;
      });
    } finally {
      runInAction(() => {
        this.checking = false;
      });
    }
  }
}
