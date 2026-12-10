import { parser } from '@lezer/go';
import { getSingleStatement } from './tree';

export const describeGoSyntax = (line: string) => {
  const text = line.trim();
  // Complete an opening block without trying to infer its contents.
  const node =
    getSingleStatement(parser.parse(text)) ??
    getSingleStatement(parser.parse(`${text}\n}`));
  if (!node) return;

  const name =
    node.getChild('DefName') ??
    (node.name === 'MethodDecl' ? node.getChild('FieldName') : null) ??
    node.getChild('TypeSpec')?.getChild('DefName') ??
    node.getChild('VarSpec')?.getChild('DefName') ??
    node.getChild('ConstSpec')?.getChild('DefName');
  return { kind: node.name, name: name && text.slice(name.from, name.to) };
};
