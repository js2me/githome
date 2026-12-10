import { parser } from '@lezer/python';
import { getSingleStatement } from './tree';

export const describePythonSyntax = (line: string) => {
  const text = line.trim();
  // Supply a body only when a hunk contains a header on its own.
  const node =
    getSingleStatement(parser.parse(text)) ??
    getSingleStatement(parser.parse(`${text}\n    pass`));
  if (!node) return;

  const name =
    node.name === 'FunctionDefinition' || node.name === 'ClassDefinition'
      ? node.getChild('VariableName')
      : null;
  return { kind: node.name, name: name && text.slice(name.from, name.to) };
};
