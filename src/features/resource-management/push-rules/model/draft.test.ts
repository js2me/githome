import { expect, it } from 'vitest';
import {
  fields,
  type PushReport,
  restricted,
} from '@/shared/api/gitlab/endpoints/projects/push-rules/rules';
import { baseline, groups, preview, reviewDraft, tabs } from './draft';

const blank: PushReport = {
  access: {
    key: 'key',
    actor: 'actor',
    admin: false,
    level: 40,
    extra: [...restricted],
  },
};
const existing: PushReport = {
  ...blank,
  rule: {
    id: 1,
    createdAt: 'date',
    unknown: false,
    values: {
      max_file_size: 20,
      deny_delete_tag: false,
      member_check: true,
      commit_message_regex: null,
      commit_message_negative_regex: '(?i)draft',
      reject_unsigned_commits: null,
    },
  },
};

it('presents all 13 GitLab checks, expressions and limits exactly once', () => {
  const names = [
    ...tabs.flatMap((tab) => [...groups[tab].checks, ...groups[tab].patterns]),
    'max_file_size',
  ];
  expect(names.sort()).toEqual([...fields].sort());
});
it('separates server defaults from explicit opt-outs', () => {
  expect(baseline(blank, 'reject_unsigned_commits')).toBeUndefined();
  expect(baseline(existing, 'reject_unsigned_commits')).toBe(false);
  const draft = { reject_unsigned_commits: false };
  expect(reviewDraft(blank, draft).patch).toEqual(draft);
  expect(reviewDraft(existing, draft).patch).toEqual({});
  expect(preview(blank, draft, true).rows[0].before).not.toBe(
    preview(blank, draft, true).rows[0].after,
  );
});
it('reviews minimal changes, preserving spaces and clearing configured RE2 patterns', () => {
  const edit = reviewDraft(existing, {
    member_check: false,
    deny_delete_tag: false,
    commit_message_regex: '  ^fix:  ',
    commit_message_negative_regex: '',
    max_file_size: '0',
  });
  expect(edit).toEqual({
    invalid: [],
    patch: {
      member_check: false,
      commit_message_regex: '  ^fix:  ',
      commit_message_negative_regex: '',
      max_file_size: 0,
    },
  });
  const result = preview(existing, edit.patch, false);
  expect(result.rows).toHaveLength(4);
  expect(result.rows.some((row) => row.after === '“  ^fix:  ”')).toBe(true);
  expect(result.hints).not.toEqual(preview(existing, edit.patch, true).hints);
});
it.each(['', '-1', '2.5', '0x10', '2147483648', '1e2', ' '])(
  'rejects invalid MiB input "%s"',
  (value) => {
    expect(reviewDraft(existing, { max_file_size: value })).toEqual({
      invalid: ['max_file_size'],
      patch: {},
    });
  },
);
it('does not turn missing settings into new checks or numeric formatting into writes', () => {
  expect(
    reviewDraft(existing, {
      max_file_size: '020',
      reject_non_dco_commits: true,
    }),
  ).toEqual({ invalid: ['reject_non_dco_commits'], patch: {} });
  expect(
    reviewDraft(existing, { max_file_size: '2147483647' }).patch.max_file_size,
  ).toBe(2147483647);
});
