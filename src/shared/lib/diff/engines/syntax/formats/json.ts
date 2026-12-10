import { parser } from '@lezer/json';
import { getSingleStatement } from '../tree';

export const describeJsonSyntax = (line: string) => {
  const text = line.trim().replace(/,\s*$/, '');
  const closing = text.endsWith('{') ? '}' : text.endsWith('[') ? ']' : '';
  const fragment = text + closing;
  if (!/^"(?:[^"\\]|\\.)*"\s*:/u.test(text)) {
    const value = getSingleStatement(parser.parse(fragment));
    return value ? { kind: value.name } : undefined;
  }

  // Property lines are not valid JSON until placed inside an object.
  const object = `{${fragment}}`;
  const properties = getSingleStatement(parser.parse(object))?.getChildren(
    'Property',
  );
  const key =
    properties?.length === 1 && properties[0].getChild('PropertyName');
  if (!key) return;
  return { kind: 'Property', name: object.slice(key.from, key.to) };
};
