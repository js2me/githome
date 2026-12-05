import { expect, it } from 'vitest';
import { decodeProjectReadmeContent } from './get-project-readme';

it('ignores README responses without text and invalid base64', () => {
  for (const value of [
    [],
    {},
    null,
    { content: null },
    { content: 42 },
    { content: '*', encoding: 'base64' },
  ]) {
    expect(decodeProjectReadmeContent(value)).toBeNull();
  }
});

it('decodes base64 and preserves plain or empty README content', () => {
  expect(
    decodeProjectReadmeContent({
      file_name: 'README.md',
      content: '0KLQtdGB0YI=',
      encoding: 'base64',
    }),
  ).toEqual({
    file_name: 'README.md',
    file_path: 'README.md',
    content: 'Тест',
    encoding: 'base64',
  });
  expect(
    decodeProjectReadmeContent({
      file_path: 'docs/Readme.md',
      content: '# Docs',
    }),
  ).toMatchObject({
    file_name: 'Readme.md',
    file_path: 'docs/Readme.md',
    content: '# Docs',
  });
  expect(decodeProjectReadmeContent({ content: '' })?.content).toBe('');
});
