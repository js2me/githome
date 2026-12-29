import { describe, expect, it } from 'vitest';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { buildFields } from './fields';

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
    for (const value of ['', '0', '-1', 'abc', '1.25']) {
      const form = draft();
      form.set('target', value);
      expect(() =>
        buildFields('transfer', { ...project, kind: 'groups' }, form),
      ).toThrow();
    }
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
});
