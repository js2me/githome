import { action, observable, reaction } from '@xmob/core';
import { createStorageData } from 'mobx-web-api';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { clearLocalReviews } from './local';

type Account = Parameters<typeof gitlabConnectionKey>[0];
type AccountIdentity = ReturnType<typeof gitlabConnectionKey>;
const syncAccounts = createStorageData({ prefix: 'githome:' }).key<unknown>(
  'gitlab-review-sync',
  [],
);
const permissions = new Map<
  string,
  { key: string; controller: AbortController }
>();
// A denied storage write must still stop pending and future publications
// in this window, without clearing the preferences of other accounts.
const blocked = observable.set<string>();

function enabledAccounts(): AccountIdentity[] {
  try {
    const saved = syncAccounts.value;
    return Array.isArray(saved)
      ? saved.filter(
          (item) =>
            Array.isArray(item) &&
            item.length === 3 &&
            typeof item[0] === 'string' &&
            typeof item[1] === 'string' &&
            (item[2] === null || typeof item[2] === 'string'),
        )
      : [];
  } catch {
    return [];
  }
}

export function reviewSyncEnabled(account: Account) {
  const [id, url, revision] = gitlabConnectionKey(account);
  return (
    !blocked.has(id) &&
    enabledAccounts().some(
      (row) => row[0] === id && row[1] === url && row[2] === revision,
    )
  );
}

function revoke(id: string) {
  permissions.get(id)?.controller.abort();
  permissions.delete(id);
}

// Every opt-in gets its own lifetime. Revoking it also cancels queued note
// writes from an MR that has already been closed, even after enabling it again.
export function reviewSyncSignal(account: Account) {
  if (!reviewSyncEnabled(account)) return;
  const [id, gitlabUrl, revision] = gitlabConnectionKey(account);
  const key = JSON.stringify([id, gitlabUrl, revision]);
  const prior = permissions.get(id);
  if (prior?.key === key && !prior.controller.signal.aborted)
    return prior.controller.signal;
  revoke(id);
  const controller = new AbortController();
  permissions.set(id, { key, controller });
  const identity = {
    id,
    gitlabUrl,
    credentialsRevision: revision ?? undefined,
  };
  reaction(
    () => reviewSyncEnabled(identity),
    (enabled) => {
      if (!enabled) revoke(id);
    },
    { signal: controller.signal },
  );
  return controller.signal;
}

export const setReviewSync = action((account: Account, enabled: boolean) => {
  if (!enabled) revoke(account.id);
  const list = enabledAccounts().filter((item) => item[0] !== account.id);
  if (enabled) list.push(gitlabConnectionKey(account));
  try {
    if (list.length) syncAccounts.value = list;
    else syncAccounts.reset();
    blocked.delete(account.id);
    if (reviewSyncEnabled(account) === enabled) return true;
  } catch {
    // Web Storage may be disabled, read-only or full.
  }
  if (!enabled) blocked.add(account.id);
  return false;
});

export function forgetReviewAccount(account: Account) {
  setReviewSync(account, false);
  clearLocalReviews(account.id);
}
