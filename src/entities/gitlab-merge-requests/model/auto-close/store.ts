import {
  action,
  compareStructural,
  computed,
  observable,
  reaction,
  runInAction,
} from '@xmob/core';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import { isOnline } from '@/shared/lib/query/connectivity';
import { appStorage } from '@/shared/lib/storage';
import { closeExpiredMergeRequests } from './check';

export const checkInterval = 5 * 60_000;
export const maxPeriod = 3650;
export interface Period {
  amount: number;
  unit: 'hour' | 'day';
}

export interface AutoCloseRule extends Period {
  account: string;
  projectId: number;
}

interface CheckResult {
  time: number;
  closed: number;
  failed: boolean;
}

const preferences = appStorage.key<AutoCloseRule[]>('mr-auto-close', []);
const accountKey = (connection: GitLabConnection) =>
  JSON.stringify(gitlabConnectionKey(connection));

export function validPeriod({ amount, unit }: Period) {
  return (
    Number.isSafeInteger(amount) &&
    amount >= 1 &&
    amount <= maxPeriod &&
    (unit === 'hour' || unit === 'day')
  );
}

export class AutoCloseStore {
  private readonly results = observable.map<string, CheckResult>();

  constructor(
    private readonly settings: Pick<SettingsStore, 'connections'>,
    private readonly saved: { value: AutoCloseRule[] } = preferences,
  ) {}

  @computed private get accounts() {
    return new Map(
      this.settings.connections.map((item) => [accountKey(item), item]),
    );
  }

  @computed private get rules() {
    const rules = this.saved.value;
    return Array.isArray(rules)
      ? rules.filter(
          (rule) =>
            rule &&
            this.accounts.has(rule.account) &&
            Number.isSafeInteger(rule.projectId) &&
            rule.projectId > 0 &&
            validPeriod(rule),
        )
      : [];
  }

  ruleFor(connection: GitLabConnection, projectId: number) {
    const account = accountKey(connection);
    return this.rules.find(
      (rule) => rule.account === account && rule.projectId === projectId,
    );
  }

  lastCheck(rule: AutoCloseRule) {
    return this.results.get(JSON.stringify(rule));
  }

  @action save(
    connection: GitLabConnection,
    projectId: number,
    period?: Period,
  ) {
    const account = accountKey(connection);
    if (
      !this.accounts.has(account) ||
      !Number.isSafeInteger(projectId) ||
      projectId <= 0 ||
      (period && !validPeriod(period))
    )
      return;
    const rules = this.rules.filter(
      (rule) => rule.account !== account || rule.projectId !== projectId,
    );
    if (period)
      rules.push({
        account,
        projectId,
        amount: period.amount,
        unit: period.unit,
      });
    this.saved.value = rules;
  }

  start() {
    const active = new Map<string, () => void>();
    const dispose = reaction(
      () => ({ rules: this.rules, online: isOnline() }),
      ({ rules, online }) => {
        // Removing a connection or rotating its credentials retires its rules.
        if (this.saved.value?.length !== rules.length) this.saved.value = rules;
        const targets = new Map(
          (online ? rules : []).map((rule) => [JSON.stringify(rule), rule]),
        );
        for (const [key, stop] of active) {
          if (targets.has(key)) continue;
          stop();
          active.delete(key);
          this.results.delete(key);
        }
        for (const [key, rule] of targets) {
          const connection = this.accounts.get(rule.account);
          if (
            active.has(key) ||
            !connection?.gitToken.trim() ||
            !connection.gitlabUrl.trim()
          )
            continue;
          active.set(key, this.watch(key, connection, rule));
        }
      },
      { fireImmediately: true, equals: compareStructural },
    );
    return () => {
      dispose();
      for (const stop of active.values()) stop();
      runInAction(() => this.results.clear());
    };
  }

  private watch(
    key: string,
    connection: GitLabConnection,
    rule: AutoCloseRule,
  ) {
    const controller = new AbortController();
    const age = rule.amount * (rule.unit === 'day' ? 24 : 1) * 3600_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      const result = await closeExpiredMergeRequests(
        connection,
        rule.projectId,
        Date.now() - age,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      runInAction(() =>
        this.results.set(key, {
          time: Date.now(),
          closed: result.closed,
          failed: result.failed,
        }),
      );
      timer = setTimeout(check, Math.max(checkInterval, result.retryAfterMs));
    };
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }
}
