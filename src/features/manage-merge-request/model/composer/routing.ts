import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { readTargetRules } from '@/shared/api/gitlab/endpoints/projects/targets/read';
import {
  type TargetProject,
  type TargetRule,
  targetForSource,
} from '@/shared/api/gitlab/endpoints/projects/targets/rules';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

// An automatic suggestion never becomes a manual selection. Keeping the rules
// with their target draft isolates late responses when switching to a fork.
export class TargetRouting {
  @observableRef accessor rules: TargetRule[] = [];
  @observable accessor pending = false;
  @observable accessor failed = false;
  private loaded = false;

  @actionBound async load(scope: TargetProject, signal: AbortSignal) {
    if (this.loaded || !scope.projectPath || signal.aborted) return;
    this.loaded = true;
    this.pending = true;
    try {
      // A slow optional EE query must not leave MR creation disabled indefinitely.
      const response = await readTargetRules(
        scope,
        AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
      );
      if (!signal.aborted)
        runInAction(() => {
          this.rules = response.rules;
        });
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          // Community Edition has no targetBranchRules field. Other failures
          // should be visible, without blocking manual branch selection.
          this.failed = !(
            error instanceof LocalizedError &&
            error.key === 'targetRules.unavailable'
          );
        });
    } finally {
      runInAction(() => {
        this.pending = false;
      });
    }
  }

  match(source: string) {
    return targetForSource(this.rules, source.trim());
  }
}

export function initialBranches(query: Record<string, unknown>) {
  const nested = query.merge_request;
  const fields = nested && typeof nested === 'object' ? nested : {};
  const get = (key: 'source_branch' | 'target_branch') => {
    const raw = (fields as Record<string, unknown>)[key] ?? query[key];
    return typeof raw === 'string' ? raw.trim() || undefined : undefined;
  };
  return { source: get('source_branch'), target: get('target_branch') };
}
