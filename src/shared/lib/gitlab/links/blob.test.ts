import { describe, expect, it } from 'vitest';
import { parseBlobLineRange, parseBlobLocation } from './blob';

const blob =
  'https://gitlab.example/oneui/frontend/nova/-/blob/cf5f6b59c0/src/app/content.tsx';

describe('GitLab blob line links', () => {
  it.each([
    ['#L142', { start: 142, end: 142 }],
    ['#L142-169', { start: 142, end: 169 }],
    ['#L142-L169', { start: 142, end: 169 }],
  ])('parses %s without changing the ref or file path', (fragment, lines) => {
    expect(parseBlobLocation(blob + fragment)).toMatchObject({
      parts: ['cf5f6b59c0', 'src', 'app', 'content.tsx'],
      lines,
    });
  });

  it.each(['#L0', '#L169-142', '#L9007199254740992', '#section'])(
    'ignores an invalid or unrelated anchor %s',
    (fragment) => {
      expect(parseBlobLineRange(fragment)).toBeUndefined();
      expect(parseBlobLocation(blob + fragment)).toBeDefined();
    },
  );
});
