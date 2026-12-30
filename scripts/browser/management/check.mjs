import { spawnSync } from 'node:child_process';

// Use separate Chrome profiles and processes so account state, Vite fixtures
// and staged commits cannot leak into another scenario.
function run(script, env = {}) {
  console.log('\nGitLab ·', script, ...Object.keys(env));
  const result = spawnSync(process.execPath, [script], {
    cwd: new URL('../../../', import.meta.url),
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run('scripts/browser-check.mjs', { GITHOME_FILES: '1' });
run('scripts/browser-check.mjs', { GITHOME_GROUP_TREE: '1' });
for (const path of [
  'home/check-local-git',
  'home/discovery/check',
  'home/clone/check',
  'home/cleanup/check',
  'home/comparison/check',
  'home/check-resource-management',
  'home/navigation/check',
  'home/status-checks/check',
  'home/deploy-keys/check',
  'home/webhooks/check',
  'home/labels/check',
  'home/milestones/check',
  'home/badges/check',
  'home/topics/check',
  'home/access/check',
  'home/access/forks',
  'home/access/push-rules',
  'home/access/notification-settings',
  'home/access/pipelines',
  'home/avatar/check',
  'home/check-mirrors',
  'home/check-deletion',
  'home/check-dialog-navigation',
  'home/transfers/check',
  'group/check-search',
  'group/settings/check',
  'group/protection/check',
  'team/check',
  'team/check-access-requests',
  'team/sharing/check',
  'files/check-tabs',
  'files/activity/check',
  'files/branches/check',
  'files/branches/issue',
  'files/initial/check',
  'files/previews/print',
  'files/previews/static',
  'files/previews/markup',
  'files/comparison/forks',
  'files/folders/check',
  'files/blame/check',
  'files/commits/check',
  'files/commits/discussions',
  'files/safety/check',
  'files/locks/check',
  'files/images/check',
  'files/image-threads/check',
  'protection/check',
  'workspace/current-section',
  'discussion/review-drafts',
  'discussion/suggestions/check',
  'discussion/outcome/check',
  'discussion/outcome/selection',
  'discussion/outcome/replies',
  'discussion/outcome/completed',
  'discussion/direct/check',
  'discussion/direct/management',
  'discussion/privacy/check',
  'discussion/versions/check',
  'discussion/paging/check',
  'discussion/note-edits/check',
  'discussion/file-patch/check',
  'versions/management/check',
  'review/approval-rules/check',
  'review/approval-rules/settings',
  'review/bulk/check',
  'review/reports/check',
  'review/time-tracking/check',
  'review/relations/check',
  'review/discussion-issues/check',
  'review/filters/check',
  'review/group/check',
  'review/management/check',
  'review/management/filters',
  'review/management/preview',
  'review/management/targets',
]) {
  run(`scripts/browser/${path}.mjs`);
}
if (process.env.GITHOME_PIPELINES_DEMO_URL) run('scripts/browser/pipelines/check-management.mjs');
