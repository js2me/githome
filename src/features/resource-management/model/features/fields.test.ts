import { describe, expect, it } from 'vitest';
import { supportsChoice } from '@/shared/api/gitlab/endpoints/projects/edits/options';
import {
  checkPipelineChanges,
  pipelineRequirement,
  supportsPipelineField,
} from '@/shared/api/gitlab/endpoints/projects/edits/pipelines';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { buildFields } from '../fields';
import { sections } from '../sections';
import { hasToggle } from './fields';

const project: Resource = {
  id: 71,
  kind: 'projects',
  fullPath: 'team/app',
  name: 'Application',
  path: 'app',
  visibility: 'private',
  description: '',
  pending: false,
};
const trains: Resource = {
  ...project,
  merge_method: 'merge',
  automatic_rebase_enabled: false,
  merge_pipelines_enabled: true,
  merge_trains_enabled: true,
  merge_train_enforcement: 'allow_bypass',
  merge_trains_skip_train_allowed: false,
  max_pipelines_per_merge_train: null,
};
function draft(
  values: Record<string, string> = {},
  toggles: Record<string, boolean> = {},
) {
  const form = new FormData();
  for (const key of ['name', 'path', 'visibility', 'description'] as const)
    form.set(key, project[key]);
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  for (const [key, value] of Object.entries(toggles)) {
    form.set(`visible_${key}`, '1');
    if (value) form.set(key, 'on');
  }
  return form;
}

describe('Project and group setting options', () => {
  it.each([
    ['merge_method', 'merge', 'projects'],
    ['squash_option', 'default_off', 'projects'],
    ['project_creation_level', 'developer', 'groups'],
    ['subgroup_creation_level', 'maintainer', 'groups'],
  ] as const)(
    'never coerces an unsupported %s to the first option',
    (key, fallback, kind) => {
      const resource = { ...project, kind, [key]: 'future' } as Resource;
      expect(supportsChoice(resource, key)).toBe(false);
      expect(sections(resource)).not.toContain(
        kind === 'groups' ? 'access' : 'merge',
      );
      expect(
        buildFields(
          'edit',
          resource,
          draft({ name: 'Edited', [key]: fallback }),
        ),
      ).toEqual({ name: 'Edited' });
      expect(() =>
        buildFields(
          'edit',
          { ...resource, [key]: fallback },
          draft({ [key]: 'future' }),
        ),
      ).toThrow();
    },
  );
  it('keeps administrator-only creation policies without granting them through a forged option', () => {
    const group = {
      ...project,
      kind: 'groups',
      project_creation_level: 'administrator',
    } as const;
    expect(supportsChoice(group, 'project_creation_level')).toBe(true);
    expect(() =>
      buildFields(
        'edit',
        { ...group, project_creation_level: 'developer' },
        draft({ project_creation_level: 'administrator' }),
      ),
    ).toThrow();
  });
});

describe('Pipeline options', () => {
  it('only shows editable fields exposed by GitLab for the project', () => {
    const ci = { ...project, protect_merge_request_pipelines: false };
    expect(sections(ci)).not.toContain('automation');
    expect(sections(ci, { edit: false })).not.toContain('automation');
    expect(sections({ ...ci, kind: 'groups' }, { edit: true })).not.toContain(
      'automation',
    );
    expect(sections(ci, { edit: true })).toContain('automation');
    expect(hasToggle(trains, 'merge_trains_enabled', true)).toBe(true);
    expect(hasToggle(trains, 'merge_trains_enabled', false)).toBe(false);
    const free = {
      ...project,
      merge_pipelines_enabled: true,
      merge_trains_enabled: false,
    };
    expect(hasToggle(free, 'merge_pipelines_enabled', true)).toBe(true);
    expect(hasToggle(free, 'merge_trains_enabled', true)).toBe(false);
    expect(
      supportsPipelineField(
        { ...trains, merge_train_enforcement: 'future' } as unknown as Resource,
        'merge_train_enforcement',
      ),
    ).toBe(false);
    expect(() =>
      checkPipelineChanges(free, { merge_trains_enabled: true }),
    ).toThrow();
  });

  it('does not send unchecked controls disabled by a parent or an inactive merge method', () => {
    const item = {
      ...trains,
      automatic_rebase_enabled: true,
      only_allow_merge_if_pipeline_succeeds: false,
      allow_merge_on_skipped_pipeline: true,
    };
    expect(buildFields('edit', item, draft({ name: 'Edited' }))).toEqual({
      name: 'Edited',
    });
    expect(() =>
      buildFields('edit', item, draft({}, { automatic_rebase_enabled: false })),
    ).toThrow();
    expect(() =>
      buildFields(
        'edit',
        item,
        draft({}, { allow_merge_on_skipped_pipeline: false }),
      ),
    ).toThrow();
    expect(
      buildFields(
        'edit',
        item,
        draft(
          { merge_method: 'ff' },
          {
            automatic_rebase_enabled: false,
            only_allow_merge_if_pipeline_succeeds: true,
            allow_merge_on_skipped_pipeline: false,
          },
        ),
      ),
    ).toEqual({
      merge_method: 'ff',
      automatic_rebase_enabled: false,
      only_allow_merge_if_pipeline_succeeds: true,
      allow_merge_on_skipped_pipeline: false,
    });
  });

  it('enables a skipped pipeline on servers that return null without normalizing it on other edits', () => {
    const item = {
      ...project,
      only_allow_merge_if_pipeline_succeeds: true,
      allow_merge_on_skipped_pipeline: null,
    };
    expect(
      buildFields(
        'edit',
        item,
        draft(
          { name: 'Edited' },
          {
            only_allow_merge_if_pipeline_succeeds: true,
            allow_merge_on_skipped_pipeline: false,
          },
        ),
      ),
    ).toEqual({ name: 'Edited' });
    expect(
      buildFields(
        'edit',
        item,
        draft(
          {},
          {
            only_allow_merge_if_pipeline_succeeds: true,
            allow_merge_on_skipped_pipeline: true,
          },
        ),
      ),
    ).toEqual({ allow_merge_on_skipped_pipeline: true });
  });

  it('guards against re-enabling hidden train settings from a previous configuration', () => {
    const off = {
      ...trains,
      merge_pipelines_enabled: false,
      merge_trains_enabled: false,
    };
    expect(
      buildFields(
        'edit',
        off,
        draft(
          {},
          { merge_pipelines_enabled: true, merge_trains_enabled: false },
        ),
      ),
    ).toEqual({ merge_pipelines_enabled: true, merge_trains_enabled: false });
    expect(
      buildFields(
        'edit',
        off,
        draft(
          {},
          {
            merge_pipelines_enabled: true,
            merge_trains_enabled: true,
            merge_trains_skip_train_allowed: false,
          },
        ),
      ),
    ).toEqual({
      merge_pipelines_enabled: true,
      merge_trains_enabled: true,
      merge_trains_skip_train_allowed: false,
    });
    expect(
      buildFields(
        'edit',
        trains,
        draft({}, { merge_pipelines_enabled: false }),
      ),
    ).toEqual({ merge_pipelines_enabled: false });
    expect(() =>
      checkPipelineChanges(off, { merge_trains_enabled: true }),
    ).toThrow();
  });

  it.each(['rebase_merge', 'ff'] as const)(
    'allows rebasing but never skipping the train on %s',
    (merge_method) => {
      const item = { ...trains, merge_method };
      expect(
        pipelineRequirement('automatic_rebase_enabled', item),
      ).toBeUndefined();
      expect(() =>
        checkPipelineChanges(item, { merge_trains_skip_train_allowed: true }),
      ).toThrow();
      expect(
        buildFields('edit', item, draft({ merge_method: 'merge' })),
      ).toEqual({
        merge_method: 'merge',
        merge_trains_skip_train_allowed: false,
      });
    },
  );
  it('validates enforcement against bypass and preserves the server default limit', () => {
    expect(() =>
      checkPipelineChanges(trains, { merge_train_enforcement: 'future' }),
    ).toThrow();
    expect(() =>
      checkPipelineChanges(trains, {
        merge_train_enforcement: 'enforce_for_all_users',
        merge_trains_skip_train_allowed: true,
      }),
    ).toThrow();
    expect(
      buildFields(
        'edit',
        trains,
        draft({
          max_pipelines_per_merge_train: '1',
          merge_train_enforcement: 'enforce_with_owner_override',
        }),
      ),
    ).toEqual({
      max_pipelines_per_merge_train: 1,
      merge_train_enforcement: 'enforce_with_owner_override',
    });
    expect(
      buildFields(
        'edit',
        { ...trains, max_pipelines_per_merge_train: 5 },
        draft({ max_pipelines_per_merge_train: '' }),
      ),
    ).toEqual({ max_pipelines_per_merge_train: null });
  });
  it.each(['0', '-1', '1e2', '1.5', '2147483648', 'abc'])(
    'rejects a pipeline limit of %s',
    (value) => {
      expect(() =>
        buildFields(
          'edit',
          trains,
          draft({ max_pipelines_per_merge_train: value }),
        ),
      ).toThrow();
    },
  );
});
