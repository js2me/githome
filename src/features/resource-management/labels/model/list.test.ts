import { expect, it } from 'vitest';
import type { Label } from '@/shared/api/gitlab/endpoints/projects/labels/contracts';
import { LabelDraft, preview } from './draft';
import { searchLabels } from './list';

const label: Label = {
  id: 7,
  name: 'Review',
  own: true,
  color: '#ffeedd',
  priority: 0,
  description: 'Code review',
  archived: false,
  subscribed: false,
};
const labels = [
  { ...label, id: 2, name: 'Needs review', priority: null },
  { ...label, id: 4, archived: true },
  { ...label, id: 9, own: false, subscribed: true },
  label,
];
it('handles duplicate names, zero priority, full-title matches and explicit archived filtering', () => {
  expect(searchLabels(labels, 'active', 'review').map((v) => v.id)).toEqual([
    7, 9, 2,
  ]);
  expect(searchLabels(labels, 'all', 'code').map((v) => v.id)).toEqual([
    7, 9, 2, 4,
  ]);
  expect(searchLabels(labels, 'inherited', '').map((v) => v.id)).toEqual([9]);
  expect(searchLabels(labels, 'archived', '').map((v) => v.id)).toEqual([4]);
  expect(searchLabels(labels, 'subscribed', '').map((v) => v.id)).toEqual([9]);
  expect(searchLabels(labels, 'priority', '')).toHaveLength(3);
  expect(searchLabels(labels, 'own', '')).toHaveLength(3);
});
it('distinguishes cleared priority from 0 and restores the draft if archiving is canceled', () => {
  const draft = new LabelDraft(label);
  expect(draft.dirty).toBe(false);
  draft.change('priority', '');
  expect(draft.fields.priority).toBeNull();
  draft.change('priority', '0');
  expect(draft.dirty).toBe(false);
  draft.archive(true);
  expect(draft.fields.priority).toBeNull();
  draft.archive(false);
  expect(draft.fields.priority).toBe(0);
  expect(draft.dirty).toBe(false);
});
it.each(['-1', '0x10', '0.5', '1e4', '5 ', '9007199254740992'])(
  'refuses invalid priority %s',
  (input) => {
    const draft = new LabelDraft(label);
    draft.change('priority', input);
    expect(draft.ready).toBe(false);
  },
);
it('uses a contrasting preview and never passes arbitrary CSS values', () => {
  expect(preview('#fAfAfA').color).toBe('#000');
  expect(preview('#111111').color).toBe('#fff');
  expect(preview('url(https://example.invalid)')).toEqual({});
});
