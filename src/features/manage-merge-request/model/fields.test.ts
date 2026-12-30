import { expect, it } from 'vitest';
import {
  localDateTime,
  newRequestFields,
  requestFields,
  titleFromBranch,
} from './fields';

const mr = {
  id: 10,
  iid: 2,
  state: 'opened',
  title: 'Main change',
  source_branch: 'feature/x',
  target_branch: 'main',
  web_url: '',
  updated_at: '',
  description: 'Old',
  lock_version: 4,
  squash: true,
  merge_after: '2026-12-09T18:00:50.000Z',
};

function data() {
  const d = new FormData();
  d.set('source', mr.source_branch);
  d.set('target', mr.target_branch);
  d.set('title', mr.title);
  d.set('description', mr.description);
  d.set('squash', 'on');
  return d;
}

it('requires distinct branches unless merging into the upstream project', () => {
  const d = data();
  d.set('source', 'main');
  expect(() => newRequestFields(d, 1)).toThrow();
  d.set('targetProject', '2');
  d.set('draft', 'on');
  expect(newRequestFields(d, 1)).toEqual({
    source_branch: 'main',
    target_branch: 'main',
    target_project_id: 2,
    title: 'Draft: Main change',
    description: 'Old',
    squash: true,
  });
});

it('changes only edited fields and includes the title/description concurrency token', () => {
  const d = data();
  d.set('after', localDateTime(mr.merge_after));
  expect(requestFields(d, mr)).toEqual({});
  d.set('description', '');
  d.delete('squash');
  expect(requestFields(d, mr)).toEqual({
    description: '',
    squash: false,
    lock_version: 4,
  });
  d.set('after', '');
  expect(requestFields(d, mr).merge_after).toBeNull();
});

it('does not clear hidden options on completed requests', () => {
  const d = data();
  d.delete('squash');
  d.set('title', 'New');
  expect(
    requestFields(d, {
      ...mr,
      state: 'merged',
      force_remove_source_branch: true,
    }),
  ).toEqual({ title: 'New', lock_version: 4 });
});

it('suggests editable titles while keeping issue references and the GitLab length limit', () => {
  expect(titleFromBranch('feature/NOVA-123-show_orders')).toBe(
    'NOVA-123 show orders',
  );
  expect(titleFromBranch('add-check')).toBe('Add check');
  expect(titleFromBranch('fix/')).toBe('');
  expect(titleFromBranch('x'.repeat(300))).toHaveLength(255);
});

it('does not replace an untouched CRLF description after native textarea normalization', () => {
  const d = data();
  d.set('after', localDateTime(mr.merge_after));
  d.set('description', 'Line one\nLine two');
  expect(
    requestFields(d, { ...mr, description: 'Line one\r\nLine two' }),
  ).toEqual({});
});
