import { expect, it } from 'vitest';
import { request, thread } from './fixture';
import {
  canApplySuggestion,
  collectSuggestions,
  hasSuggestionOverlap,
} from './list';

it('uses the new file of a rename and snapshots author, range and contents', () => {
  const discussion = thread();
  const note = discussion.notes[0];
  const [item] = collectSuggestions([discussion]);
  note.author.name = 'Renamed';
  note.position.line_range.start.new_line = 55;
  note.suggestions[0].to_content = 'replacement';
  expect(item).toMatchObject({
    id: 5,
    discussionId: 'thread-5',
    noteId: 205,
    path: 'new.ts',
    author: { id: 3, name: 'Alice' },
    from_line: 10,
    to_line: 11,
    position: { line_range: { start: { new_line: 10 } } },
    to_content: 'new\n',
    from_content: 'a\nb\n',
  });
  expect(canApplySuggestion(item, request)).toBe(true);
  expect(canApplySuggestion({ ...item, to_content: '' }, request)).toBe(true);
});

it('ignores plain Markdown, system notes, invalid and ambiguous suggestions', () => {
  const discussion = thread();
  const note = discussion.notes[0];
  const suggestion = note.suggestions[0];
  expect(collectSuggestions(null)).toEqual([]);
  expect(
    collectSuggestions([
      {
        ...discussion,
        notes: [
          { ...note, body: '```suggestion\nnew\n```', suggestions: null },
          { ...note, type: 'DiscussionNote' },
          { ...note, system: true },
          { ...note, position: null },
          {
            ...note,
            suggestions: [
              { ...suggestion, id: -1 },
              { ...suggestion, from_line: 12 },
              { ...suggestion, to_line: 10.5 },
            ],
          },
        ],
      },
    ]),
  ).toEqual([]);
  expect(collectSuggestions([discussion, thread(), thread(6)])).toMatchObject([
    { id: 6 },
  ]);
});

it('keeps inactive suggestions visible while disallowing submission', () => {
  const discussion = thread();
  const note = discussion.notes[0];
  note.suggestions.push({
    ...note.suggestions[0],
    id: 6,
    applied: true,
    appliable: false,
  });
  note.suggestions[0].appliable = false;
  const changes = collectSuggestions([discussion]);
  expect(changes).toHaveLength(2);
  expect(changes.some((item) => canApplySuggestion(item, request))).toBe(false);
});

it('requires a current diff, an open MR and a valid new-side text anchor', () => {
  const [item] = collectSuggestions([thread()]);
  for (const patch of [
    { state: 'merged' },
    { rebase_in_progress: true },
    { source_project_id: null },
    { source_branch: '..' },
    { diff_refs: null },
    { sha: 'd'.repeat(40) },
  ])
    expect(canApplySuggestion(item, { ...request, ...patch })).toBe(false);
  for (const patch of [
    { new_path: 'another.ts' },
    { new_line: null },
    { new_line: 20 },
    { position_type: 'image' },
    { head_sha: null },
    { base_sha: 'e'.repeat(40) },
    { start_sha: 'f'.repeat(40) },
  ])
    expect(
      canApplySuggestion(
        { ...item, position: { ...item.position, ...patch } },
        request,
      ),
    ).toBe(false);
  expect(
    canApplySuggestion({ ...item, to_content: item.from_content }, request),
  ).toBe(false);
});

it('distinguishes adjacent, overlapping and duplicate selections without reordering them', () => {
  const [first, second, third] = collectSuggestions([
    thread(),
    thread(6, 12),
    thread(7, 11),
  ]);
  const items = [second, first];
  expect(hasSuggestionOverlap(items)).toBe(false);
  expect(items).toEqual([second, first]);
  expect(hasSuggestionOverlap([...items, third])).toBe(true);
  expect(hasSuggestionOverlap([...items, { ...third, path: 'other.ts' }])).toBe(
    false,
  );
  expect(hasSuggestionOverlap([first, { ...second, id: first.id }])).toBe(true);
});
