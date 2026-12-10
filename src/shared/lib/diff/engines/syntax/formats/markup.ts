import { parser as html } from '@lezer/html';
import { parser as xml } from '@lezer/xml';
import { getSingleStatement } from '../tree';

export const describeMarkupSyntax = (line: string, svg = false) => {
  const parser = svg ? xml : html;
  const text = line.trim();
  // SVG requires a closing tag even when the opening tag is alone in the patch.
  const opener =
    svg && !text.endsWith('/>') && /^<([\w:.-]+)(?:\s[^<]*)?>$/u.exec(text);
  const source = opener ? `${text}</${opener[1]}>` : text;
  const node = getSingleStatement(parser.parse(source));
  if (!node) return;

  if (node.name === 'Text' && /^[\w:.-]+\s*=/u.test(text)) {
    const prefix = '<diff-node ';
    const tag = getSingleStatement(
      parser.parse(`${prefix}${text}></diff-node>`),
    )?.getChild('OpenTag');
    const attributes = tag?.getChildren('Attribute');
    const name =
      attributes?.length === 1 && attributes[0].getChild('AttributeName');
    if (name) {
      const attribute = text.slice(
        name.from - prefix.length,
        name.to - prefix.length,
      );
      return {
        kind: 'Attribute',
        name: svg ? attribute : attribute.toLowerCase(),
      };
    }
  }

  const tag =
    node.getChild('OpenTag') ?? node.getChild('SelfClosingTag') ?? node;
  const name = tag.getChild('TagName');
  if (name) {
    const tagName = text.slice(name.from, name.to);
    return {
      kind: tag.name === 'MismatchedCloseTag' ? 'CloseTag' : 'OpenTag',
      name: svg ? tagName : tagName.toLowerCase(),
    };
  }
  return { kind: node.name };
};
