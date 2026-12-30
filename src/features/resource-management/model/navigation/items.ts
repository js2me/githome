import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import type { ManagementAccess } from '@/shared/api/gitlab/endpoints/projects/management-access';
import { t } from '@/shared/lib/i18n';
import {
  type Choice,
  type Section,
  sectionFor,
  showDeployKeys,
  showPlanning,
  showPushRules,
  showWebhooks,
} from '../sections';

export const groups = {
  settings: ['edit', 'avatar', 'access'],
  code: [
    'branchDefaults',
    'groupProtection',
    'merge',
    'automation',
    'templates',
  ],
  tools: ['actions', 'export', 'mirrors', 'pull'],
} as const satisfies Record<string, Section[]>;
export type Group = keyof typeof groups;
export interface Item {
  id: string;
  section: Section;
  label: string;
  keywords?: string;
  target?: string;
}
export function sectionLabel(section: Section) {
  return t(
    section === 'edit'
      ? 'management.general'
      : section === 'actions'
        ? 'common.actions'
        : section === 'merge'
          ? 'common.mergeRequests'
          : `management.${section}`,
  );
}
export function sectionItem(section: Section): Item {
  return {
    id: section,
    section,
    label: sectionLabel(section),
    keywords: section === 'merge' ? 'MR merge requests' : undefined,
  };
}
export function actionLabel(action: Choice) {
  return t(
    action === 'createGroup'
      ? 'management.createSubgroup'
      : `management.${action}`,
  );
}
export function actionItems(
  resource: Resource,
  access: ManagementAccess,
  choices: Choice[],
  sections: Section[],
) {
  const items: Item[] = [];
  for (const action of choices) {
    const section = sectionFor(action);
    if (
      !(section === 'actions' || section === 'danger') ||
      !sections.includes(section)
    )
      continue;
    const label = actionLabel(action);
    items.push({
      section,
      id: action,
      label,
      keywords: action === 'delete' ? t('resourceNav.deletion') : undefined,
      target: `[data-action="${action}"]`,
    });
  }
  if (sections.includes('actions')) {
    if (showPlanning(resource, access))
      for (const id of ['labels', 'milestones', 'badges'] as const) {
        const prefix = id === 'labels' ? 'resourceLabels' : id;
        items.push({
          section: 'actions',
          id,
          label: t(`${prefix}.title`),
          keywords: t(`${prefix}.entry`),
          target: `[data-manage-${id}]`,
        });
      }
    if (showPushRules(resource, access))
      items.push({
        section: 'actions',
        id: 'pushRules',
        label: t('pushRules.title'),
        keywords: t('pushRules.entry'),
        target: '[data-push-rules]',
      });
    if (showDeployKeys(resource, access))
      items.push({
        section: 'actions',
        id: 'deployKeys',
        label: t('deployKeys.title'),
        keywords: `deploy keys SSH ${t('deployKeys.entry')}`,
        target: '[data-deploy-keys]',
      });
    if (resource.kind === 'projects')
      items.push({
        section: 'actions',
        id: 'forks',
        label: t('forks.title'),
        keywords: t('forks.entry'),
        target: '[data-forks]',
      });
    if (showWebhooks(resource, access))
      items.push({
        section: 'actions',
        id: 'webhooks',
        label: t('hooks.title'),
        keywords: t('hooks.entry'),
        target: '[data-webhooks]',
      });
  }
  return items;
}
function normalize(text: string) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/[\s_/-]+/gu, ' ')
    .trim();
}
function rank(needle: string, item: Item) {
  const label = normalize(item.label);
  if (item.target && normalize(item.id) === needle) return 0;
  if (label === needle) return 1;
  if (label.startsWith(needle)) return 2;
  if (label.includes(needle)) return 3;
  const all = normalize(
    [item.label, item.id, item.keywords, sectionLabel(item.section)].join(' '),
  );
  if (needle.split(' ').every((word) => all.includes(word))) return 4;
  return -1;
}
export function searchItems(query: string, items: Item[]) {
  const needle = normalize(query);
  if (!needle) return [];
  return items
    .map((item) => ({ item, score: rank(needle, item) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => a.score - b.score)
    .map(({ item }) => item);
}
