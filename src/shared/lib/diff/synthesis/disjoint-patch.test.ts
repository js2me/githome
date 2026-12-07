import { applyPatch, createTwoFilesPatch } from 'diff';
import { expect, it } from 'vitest';
import { buildModifiedFileUnifiedDiff } from '../build-synthetic-diff';

it.each(['\n', '\r\n', ''])(
  'reconstructs a full rewrite exactly with ending %j',
  (ending) => {
    const oldContent = `${'deleted line text\r\n'.repeat(2500)}last old${ending}`;
    const newContent = `${'added line text\r\n'.repeat(24)}last new${ending}`;
    const path = 'папка/renamed.ts';
    const patch = buildModifiedFileUnifiedDiff(
      path,
      path,
      oldContent,
      newContent,
    );
    expect(patch).toEqual(
      createTwoFilesPatch(path, path, oldContent, newContent),
    );
    expect(applyPatch(oldContent, patch)).toBe(newContent);
  },
);

it('keeps common context when there is an exact matching line', () => {
  const oldContent = `${'shared line\n'.repeat(3000)}last old\n`;
  const newContent = `${'shared line\n'.repeat(3000)}last new\n`;

  expect(
    buildModifiedFileUnifiedDiff('old.ts', 'new.ts', oldContent, newContent),
  ).toEqual(createTwoFilesPatch('old.ts', 'new.ts', oldContent, newContent));
});
