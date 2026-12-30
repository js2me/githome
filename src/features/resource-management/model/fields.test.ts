import { describe, expect, it } from 'vitest';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { buildFields, suggestedPath } from './fields';

const project: Resource = {
  id: 8,
  kind: 'projects',
  name: 'Demo',
  path: 'demo',
  description: '',
  visibility: 'private',
  fullPath: 'a/demo',
  pending: false,
};
function draft() {
  const form = new FormData();
  for (const key of ['name', 'path', 'description', 'visibility'] as const)
    form.set(key, project[key]);
  return form;
}
describe('GitLab resource fields', () => {
  it('saves issue branch template variables verbatim and allows resetting the pattern', () => {
    const form = draft();
    const key = 'issue_branch_template';
    const template = '%{id}-%{branch_creator}/%{title}';
    form.set(key, template);
    expect(buildFields('edit', { ...project, [key]: null }, form)).toEqual({
      [key]: template,
    });
    form.set(key, '');
    expect(buildFields('edit', { ...project, [key]: template }, form)).toEqual({
      [key]: '',
    });
  });
  it('uses distinct target keys for projects, subgroups and transfers', () => {
    const form = draft();
    form.set('target', '19');
    form.set('readme', 'on');
    form.set('default_branch', 'develop');
    const group = { ...project, kind: 'groups' } as const;
    expect(buildFields('createProject', group, form)).toMatchObject({
      namespace_id: 19,
      initialize_with_readme: true,
      default_branch: 'develop',
    });
    expect(buildFields('createGroup', group, form)).toEqual({
      parent_id: 19,
      name: 'Demo',
      path: 'demo',
      description: '',
      visibility: 'private',
    });
    expect(buildFields('transfer', group, form)).toEqual({ group_id: 19 });
    expect(buildFields('transfer', project, form)).toEqual({ namespace: 19 });
  });
  it('never turns an invalid transfer into a top-level group', () => {
    for (const value of ['', '0', '-1', 'abc', '1.25', '1e5', '0x19']) {
      const form = draft();
      form.set('target', value);
      expect(() =>
        buildFields('transfer', { ...project, kind: 'groups' }, form),
      ).toThrow();
    }
  });
  it('requires explicit promotion of a subgroup with no simultaneous target', () => {
    const form = draft();
    form.set('promote', 'on');
    const child = { ...project, kind: 'groups', parent_id: 3 } as const;
    expect(buildFields('transfer', child, form)).toEqual({});
    expect(() => buildFields('transfer', project, form)).toThrow();
    expect(() =>
      buildFields('transfer', { ...child, parent_id: null }, form),
    ).toThrow();
    form.set('target', '3');
    expect(() => buildFields('transfer', child, form)).toThrow();
  });
  it('requires the additional acknowledgement only for permanent removal', () => {
    const form = draft();
    expect(buildFields('delete', project, form)).toEqual({});
    expect(() => buildFields('purge', project, form)).toThrow();
    form.set('purgeAcknowledged', 'on');
    expect(buildFields('purge', project, form)).toEqual({});
  });
  it('updates only changed fields, preserving intentional clearing and false', () => {
    const form = draft();
    expect(() => buildFields('edit', project, form)).toThrow();
    form.set('topics', 'git, , dev');
    expect(
      buildFields(
        'edit',
        {
          ...project,
          description: 'old',
          only_allow_merge_if_pipeline_succeeds: true,
        },
        form,
      ),
    ).toEqual({
      description: '',
      topics: ['git', 'dev'],
      only_allow_merge_if_pipeline_succeeds: false,
    });
  });
  it('never submits an empty visibility for disabled project settings', () => {
    const form = draft();
    form.delete('visibility');
    form.set('name', 'Renamed');
    expect(buildFields('edit', project, form)).toEqual({ name: 'Renamed' });
  });
});

it('suggests an editable GitLab path from a project or group name', () => {
  expect(suggestedPath('Новый проект')).toBe('novyy-proekt');
  expect(suggestedPath(' Équipe / Démo #12 ')).toBe('equipe-demo-12');
  expect(suggestedPath(' / ')).toBe('');
});
