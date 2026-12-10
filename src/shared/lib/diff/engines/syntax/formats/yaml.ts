import { parser } from '@lezer/yaml';
import { getSingleStatement } from '../tree';

export const describeYamlSyntax = (line: string) => {
  const text = line.trim();
  const closing = text.endsWith('{') ? '}' : text.endsWith('[') ? ']' : '';
  const root =
    getSingleStatement(parser.parse(text)) ??
    (closing ? getSingleStatement(parser.parse(text + closing)) : undefined);
  const value = root?.name === 'Document' ? root.firstChild : root;
  if (!value) return;
  const items = value.getChildren('Item');
  const pairs = (
    items.length === 1 ? items[0].getChild('BlockMapping') : value
  )?.getChildren('Pair');
  const key = pairs?.length === 1 && pairs[0].getChild('Key');
  return {
    kind: items.length
      ? key
        ? 'SequenceMapping'
        : 'SequenceItem'
      : value.name,
    name: key ? text.slice(key.from, key.to) : undefined,
  };
};
