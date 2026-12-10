import { parser } from '@lezer/css';
import { getSingleStatement } from '../tree';

export const describeCssSyntax = (line: string) => {
  const text = line.trim();
  if (/^[\p{L}\p{N}_\\-]+\s*:/u.test(text) && !text.endsWith('{')) {
    // The grammar expects a selector around an isolated declaration.
    const prefix = 'a{';
    const declarations = getSingleStatement(parser.parse(`${prefix}${text}}`))
      ?.getChild('Block')
      ?.getChildren('Declaration');
    const declaration =
      declarations?.length === 1 ? declarations[0] : undefined;
    const property =
      declaration?.getChild('PropertyName') ??
      declaration?.getChild('VariableName');
    if (property) {
      const name = text.slice(
        property.from - prefix.length,
        property.to - prefix.length,
      );
      return {
        kind: 'Declaration',
        name: name.startsWith('--') ? name : name.toLowerCase(),
      };
    }
  }

  const fragment = text.endsWith('{') ? `${text}}` : text;
  const rule = getSingleStatement(parser.parse(fragment));
  if (!rule) return;
  const block = rule.getChild('Block');
  const name =
    rule.name === 'RuleSet' && block
      ? text.slice(0, block.from).trim()
      : undefined;
  return { kind: rule.name, name };
};
