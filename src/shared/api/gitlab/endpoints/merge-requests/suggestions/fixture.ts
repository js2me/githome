import type {
  ReviewDiscussion,
  ReviewSuggestion,
} from '@/shared/api/forge/review-contracts';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

const refs = {
  base_sha: 'a'.repeat(40),
  start_sha: 'b'.repeat(40),
  head_sha: 'c'.repeat(40),
};
const time = '2026-12-29T12:34:00Z';

export const request = {
  id: 101,
  iid: 7,
  project_id: 17,
  source_project_id: 71,
  source_branch: 'feature/fork',
  target_branch: 'main',
  state: 'opened',
  sha: refs.head_sha,
  diff_refs: refs,
  title: 'Review',
  web_url: 'https://example.test/group/repo/-/merge_requests/7',
  updated_at: time,
} satisfies GitLabMergeRequestDC;

export function thread(id = 5, line = 10) {
  const change: ReviewSuggestion = {
    id,
    from_line: line,
    to_line: line + 1,
    appliable: true,
    applied: false,
    from_content: 'a\nb\n',
    to_content: 'new\n',
  };
  return {
    id: `thread-${id}`,
    individual_note: false,
    notes: [
      {
        id: id + 200,
        type: 'DiffNote',
        body: 'Please simplify',
        author: { id: 3, username: 'alice', name: 'Alice' },
        created_at: time,
        updated_at: time,
        resolved: false,
        position: {
          ...refs,
          position_type: 'text',
          old_path: 'old.ts',
          new_path: 'new.ts',
          new_line: line + 1,
          line_range: {
            start: { type: 'new', new_line: line },
            end: { type: 'new', new_line: line + 1 },
          },
        },
        suggestions: [change],
      },
    ],
  } satisfies ReviewDiscussion;
}
