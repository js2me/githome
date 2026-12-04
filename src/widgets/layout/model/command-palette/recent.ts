import { appStorage } from '@/shared/lib/storage';

interface RecentTarget {
  account: string;
  projectId: number;
  iid?: number;
  title: string;
  path: string;
  openedAt: number;
}

const history = appStorage.key<RecentTarget[]>('palette-recent-targets', []);

export function readRecentTargets(account: string | null) {
  return account
    ? history.value.filter((target) => target.account === account)
    : [];
}

export function rememberRecentTarget(target: RecentTarget) {
  history.value = [
    target,
    ...history.value.filter(
      ({ account, projectId, iid }) =>
        account !== target.account ||
        projectId !== target.projectId ||
        iid !== target.iid,
    ),
  ].slice(0, 100);
}
