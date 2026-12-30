import { actionBound, computed, observableRef, runInAction } from '@xmob/core';
import {
  downloadPatch,
  type PatchFormat,
  type PatchSource,
  patchAddress,
} from '@/shared/api/gitlab/endpoints/repository/compare/download';

function key(source: PatchSource) {
  const { connection, projectPath, target } = source;
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    projectPath,
    target,
  ]);
}

export class PatchDownload {
  @observableRef private accessor state:
    | { scope: string; signal: AbortSignal; fallback?: string }
    | undefined;

  constructor(
    private readonly source: () => PatchSource | undefined,
    private readonly unmount: AbortSignal,
  ) {}

  @computed get available() {
    const source = this.source();
    return !!source && !!patchAddress(source, 'diff');
  }

  @computed private get active() {
    const source = this.source();
    const state = this.state;
    if (state && !state.signal.aborted && source && key(source) === state.scope)
      return state;
    return undefined;
  }

  get busy() {
    return !!this.active && !this.active.fallback;
  }

  get fallback() {
    return this.active?.fallback;
  }

  @actionBound async save(format: PatchFormat) {
    const source = this.source();
    if (!source || this.busy || this.unmount.aborted || source.signal?.aborted)
      return;
    const address = patchAddress(source, format);
    if (!address) return;
    const signal = source.signal
      ? AbortSignal.any([source.signal, this.unmount])
      : this.unmount;
    const state = { scope: key(source), signal };
    this.state = state;
    try {
      const { blob, name } = await downloadPatch(source, format, signal);
      if (signal.aborted || this.active !== state) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      link.click();
    } catch {
      if (!signal.aborted && this.active === state)
        runInAction(() => {
          this.state = { ...state, fallback: address.url };
        });
    } finally {
      if (this.state === state)
        runInAction(() => {
          this.state = undefined;
        });
    }
  }
}
