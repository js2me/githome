import { describe, expect, it } from 'vitest';
import {
  allowedLevels,
  featureField,
  featureNames,
} from '@/shared/api/gitlab/endpoints/projects/edits/features';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { buildFields } from '../fields';
import { sections } from '../sections';
import {
  accessSummary,
  changedAccess,
  ProjectAccessDraft,
  presentFeatures,
} from './access';

const project: Resource = {
  id: 32,
  kind: 'projects',
  name: 'Library',
  path: 'library',
  fullPath: 'team/library',
  visibility: 'internal',
  description: '',
  pending: false,
  repository_access_level: 'enabled',
  merge_requests_access_level: 'enabled',
  issues_access_level: 'private',
  builds_access_level: 'private',
  pages_access_level: 'enabled',
  package_registry_access_level: 'private',
  wiki_access_level: 'disabled',
};
function formFor(data: Resource) {
  const form = new FormData();
  for (const key of [
    'name',
    'path',
    'description',
    'visibility',
    ...presentFeatures(data).map(featureField),
  ] as const)
    form.set(key, data[key] ?? '');
  return form;
}

describe('GitLab project feature visibility', () => {
  it('shows exactly the available access settings without inventing fields on groups and older servers', () => {
    expect(new Set(featureNames).size).toBe(20);
    expect(presentFeatures(project)).toHaveLength(7);
    expect(presentFeatures({ ...project, kind: 'groups' })).toEqual([]);
    expect(sections(project, {})).toContain('access');
    expect(sections(project, { edit: false })).not.toContain('access');
    const form = formFor(project);
    form.set('unknown_access_level', 'public');
    form.set('model_experiments_access_level', 'enabled');
    form.set('wiki_access_level', 'private');
    expect(buildFields('edit', project, form)).toEqual({
      wiki_access_level: 'private',
    });
  });

  it('does not change dependent features until the user confirms the lower repository level', () => {
    const draft = new ProjectAccessDraft(project);
    draft.set('repository', 'private');
    expect(draft.needsAdjustment).toEqual(['merge_requests']);
    expect(draft.levels.merge_requests_access_level).toBe('enabled');
    draft.matchRepository();
    expect(draft.needsAdjustment).toEqual([]);
    expect(draft.levels.merge_requests_access_level).toBe('private');
    draft.set('repository', 'disabled');
    expect(draft.needsAdjustment).toEqual(['merge_requests', 'builds']);
    draft.matchRepository();
    expect(draft.levels.builds_access_level).toBe('disabled');
    expect(draft.levels.issues_access_level).toBe('private');
    draft.set('repository', 'enabled');
    expect(draft.levels.builds_access_level).toBe('disabled');
    expect(project.builds_access_level).toBe('private');
  });

  it('validates actual submitted values including changes made outside the select controls', () => {
    const form = formFor(project);
    form.set('repository_access_level', 'disabled');
    expect(() => buildFields('edit', project, form)).toThrow();
    form.set('merge_requests_access_level', 'disabled');
    expect(() => buildFields('edit', project, form)).toThrow();
    form.set('builds_access_level', 'disabled');
    expect(buildFields('edit', project, form)).toEqual({
      repository_access_level: 'disabled',
      merge_requests_access_level: 'disabled',
      builds_access_level: 'disabled',
    });
    form.set('issues_access_level', 'public');
    expect(() => buildFields('edit', project, form)).toThrow();
    form.set('issues_access_level', 'invalid');
    expect(() => buildFields('edit', project, form)).toThrow();
  });

  it('validates Pages against the intended project visibility and allows a public package registry', () => {
    expect(allowedLevels('pages', 'private')).toEqual([
      'disabled',
      'private',
      'public',
    ]);
    expect(allowedLevels('pages', 'public')).toEqual([
      'disabled',
      'private',
      'enabled',
    ]);
    expect(allowedLevels('pages', 'internal')).toEqual([
      'disabled',
      'private',
      'enabled',
      'public',
    ]);
    const draft = new ProjectAccessDraft(project);
    draft.setVisibility('private');
    expect(draft.invalidPages).toBe(true);
    const form = formFor(project);
    expect(() => changedAccess(project, form, 'private')).toThrow();
    draft.set('pages', 'public');
    expect(draft.invalidPages).toBe(false);
    draft.setVisibility('public');
    expect(draft.invalidPages).toBe(true);
    form.set('pages_access_level', 'private');
    form.set('package_registry_access_level', 'public');
    const fields = changedAccess(project, form, 'private');
    expect(fields).toEqual({
      pages_access_level: 'private',
      package_registry_access_level: 'public',
    });
    expect(accessSummary(project, fields)).toMatchObject({
      published: true,
      rows: expect.arrayContaining([
        expect.objectContaining({ label: 'Package registry' }),
      ]),
    });
  });

  it('never normalizes a legacy value during an unrelated edit', () => {
    const old = { ...project, visibility: 'private' as const };
    const form = formFor(old);
    form.set('name', 'New name');
    form.delete('pages_access_level');
    expect(buildFields('edit', old, form)).toEqual({ name: 'New name' });
    expect(accessSummary(old, { name: 'New name' }).rows).toEqual([]);
  });
});
