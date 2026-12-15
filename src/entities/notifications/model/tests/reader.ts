import type { GitLabPage } from '@/shared/api/gitlab/endpoints/notifications/read';
import { poll, type Snapshot } from '../monitor/poll';
import { emptySubscription, type Subscription } from '../subscription';

export const account = {
  id: 'first',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'private',
  credentialsRevision: 'version',
};
export const subscription = emptySubscription(account, 3, 'team/app');
export const now = Date.parse('2026-04-22T12:00:00.000Z');
export const at = (seconds: number) =>
  new Date(now + seconds * 1000).toISOString();

export function collect(
  settings: Partial<Subscription>,
  previous: Snapshot,
  pages: GitLabPage[],
  time = now,
) {
  const reader = poll({ ...subscription, ...settings }, previous);
  let step = reader.next();
  const urls: string[] = [];
  for (const page of pages) {
    if (step.done) throw new Error('Unexpected end of reader');
    urls.push(step.value);
    step = reader.next({ time, ...page });
  }
  if (!step.done) throw new Error(`Missing mock for ${step.value}`);
  return { urls, ...step.value };
}
