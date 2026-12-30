import { afterEach, expect, it } from 'vitest';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { setLanguage } from '@/shared/lib/i18n';
import { choices, sections } from '../sections';
import { actionItems, groups, searchItems, sectionItem } from './items';

const resource: Resource = {
  id: 2,
  kind: 'projects',
  name: 'Demo',
  path: 'demo',
  description: 'description',
  visibility: 'private',
  fullPath: 'team/demo',
  pending: false,
};
const all = { edit: true, pushRules: true };
function available(
  subject = resource,
  access: Parameters<typeof choices>[1] = all,
) {
  const list = sections(subject, access);
  return [
    ...list.map(sectionItem),
    ...actionItems(subject, access, choices(subject, access), list),
  ];
}
afterEach(() => setLanguage('en'));
it('finds SSH deploy keys only for an active project with verified administration rights', () => {
  setLanguage('ru');
  expect(searchItems('deploy keys', available())[0]).toMatchObject({
    id: 'deployKeys',
    target: '[data-deploy-keys]',
  });
  expect(searchItems('ключи', available())[0]?.id).toBe('deployKeys');
  for (const entries of [
    available(resource, {}),
    available(resource, { edit: false }),
    available({ ...resource, kind: 'groups' }),
    available({ ...resource, archived: true }),
    available({ ...resource, pending: true }),
    available(resource, { edit: true, parentDeletion: true }),
  ]) {
    expect(entries.map(({ id }) => id)).not.toContain('deployKeys');
  }
});
it('shows personal label subscriptions to group viewers without any settings actions', () => {
  const viewer = {
    edit: false,
    delete: false,
    archive: false,
    createGroup: false,
    createProject: false,
    transfer: false,
    planning: true,
  };
  const group = { ...resource, kind: 'groups' } as const;
  for (const id of ['milestones', 'badges']) {
    expect(searchItems(id, available(group, viewer))[0]).toMatchObject({
      section: 'actions',
      target: `[data-manage-${id}]`,
    });
  }
  expect(searchItems('labels', available(group, viewer))[0]).toMatchObject({
    section: 'actions',
    target: '[data-manage-labels]',
  });
  expect(
    searchItems(
      'labels',
      available(group, { ...viewer, parentDeletion: true }),
    ),
  ).toEqual([]);
  expect(
    searchItems('labels', available({ ...group, archived: true }, viewer)),
  ).toEqual([]);
});
it('keeps the danger zone separate and assigns every other available section to a single group', () => {
  const visible = Object.values(groups).flat();
  expect(new Set(visible).size).toBe(visible.length);
  expect(visible).not.toContain('danger');
  for (const kind of ['projects', 'groups'] as const) {
    const items = sections(
      {
        ...resource,
        kind,
        fullPath: 'demo',
        avatar_url: null,
        default_branch: 'main',
        request_access_enabled: true,
        ci_config_path: null,
        merge_commit_template: null,
      },
      all,
    );
    for (const item of items.filter((name) => name !== 'danger'))
      expect(visible).toContain(item);
  }
});
it.each([
  ['en', 'repository deletion'],
  ['fr', 'suppression depot'],
  ['ru', 'удаление группы'],
  ['zh-CN', '删除'],
])('locates deletion using %s terminology', (language, query) => {
  setLanguage(language);
  const entries = available(
    language === 'ru' ? { ...resource, kind: 'groups' } : resource,
  );
  expect(searchItems(query, entries)[0]).toMatchObject({
    id: 'delete',
    section: 'danger',
    target: '[data-action="delete"]',
  });
});
it('matches API field names, ignores accents and separators and favors exact labels', () => {
  const entries = [
    ...available(),
    {
      section: 'merge' as const,
      label: 'Delete source branch',
      id: 'remove_source_branch_after_merge',
    },
  ];
  expect(searchItems('delete', entries)[0].id).toBe('delete');
  expect(searchItems(' SOURCE-branch after ', entries)[0].id).toBe(
    'remove_source_branch_after_merge',
  );
  expect(searchItems('mr', entries)[0].id).toBe('merge');
  expect(searchItems('puSH rules', entries)[0].id).toBe('pushRules');
  expect(searchItems('  /_', entries)).toEqual([]);
});
it('excludes unavailable actions and project-only tools from group results', () => {
  const access = {
    delete: false,
    archive: false,
    transfer: false,
    createGroup: false,
    createProject: false,
    edit: false,
    pushRules: false,
  };
  const items = available({ ...resource, kind: 'groups' }, access);
  expect(items).toEqual([]);
  const project = available(resource, access);
  expect(project.map(({ id }) => id)).not.toContain('pushRules');
  expect(searchItems('delete', project)).toEqual([]);
  const group = available({ ...resource, kind: 'groups' });
  expect(group.map(({ id }) => id)).not.toContain('forks');
  expect(searchItems('create subgroup', group)[0].id).toBe('createGroup');
});
it('does not include personal settings or form values in the index', () => {
  expect(JSON.stringify(available())).not.toMatch(
    /team\/demo|description|private/,
  );
});

it('prefers an exact API field name over the matching group section title', () => {
  const name = {
    section: 'branchDefaults' as const,
    id: 'default_branch',
    label: 'Name for new projects',
    target: '[name=default_branch]',
  };
  expect(
    searchItems('default_branch', [sectionItem('branchDefaults'), name])[0],
  ).toBe(name);
});
