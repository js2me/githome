import type { ResourceKind } from '../management';

// The REST settings and the trigger labels in the delivery log use different names.
const triggers = {
  push_events: 'push_hooks',
  tag_push_events: 'tag_push_hooks',
  merge_requests_events: 'merge_request_hooks',
  issues_events: 'issue_hooks',
  confidential_issues_events: 'confidential_issue_hooks',
  note_events: 'note_hooks',
  confidential_note_events: 'confidential_note_hooks',
  emoji_events: 'emoji_hooks',
  milestone_events: 'milestone_hooks',
  wiki_page_events: 'wiki_page_hooks',
  job_events: 'job_hooks',
  pipeline_events: 'pipeline_hooks',
  deployment_events: 'deployment_hooks',
  releases_events: 'release_hooks',
  feature_flag_events: 'feature_flag_hooks',
  vulnerability_events: 'vulnerability_hooks',
  resource_access_token_events: 'resource_access_token_hooks',
  resource_deploy_token_events: 'resource_deploy_token_hooks',
  project_events: 'project_hooks',
  subgroup_events: 'subgroup_hooks',
  member_events: 'member_hooks',
  duo_flow_callback_enabled: 'duo_flow_callback_hooks',
} as const;
export type HookEvent = keyof typeof triggers;
export const allEvents = Object.keys(triggers) as HookEvent[];
export const hookEvents = (kind: ResourceKind) =>
  allEvents.filter((key) =>
    kind === 'projects'
      ? !['project_events', 'subgroup_events', 'member_events'].includes(key)
      : key !== 'resource_deploy_token_events',
  );
export function matchEvent(trigger: unknown) {
  return allEvents.find((key) => triggers[key] === trigger || key === trigger);
}
const tests = new Set<HookEvent>([
  'push_events',
  'tag_push_events',
  'issues_events',
  'confidential_issues_events',
  'note_events',
  'merge_requests_events',
  'job_events',
  'pipeline_events',
  'wiki_page_events',
  'releases_events',
  'milestone_events',
  'emoji_events',
  'resource_access_token_events',
  'resource_deploy_token_events',
]);
export const canTest = (event: HookEvent) => tests.has(event);
export const categories = [
  'successful',
  'client_failure',
  'server_failure',
] as const;
export const validCode = (status: unknown): status is string =>
  typeof status === 'string' && /^[1-5]\d{2}$/.test(status);
export type HistoryFilter = '' | (typeof categories)[number] | number;
export function validFilter(filter: HistoryFilter) {
  return (
    filter === '' ||
    (typeof filter === 'number'
      ? validCode(String(filter))
      : categories.includes(filter))
  );
}
