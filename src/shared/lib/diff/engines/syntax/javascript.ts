import { parser } from '@lezer/javascript';
import { hasSyntaxErrors } from './tree';

const ts = parser.configure({ dialect: 'ts' });
const tsx = parser.configure({ dialect: 'ts jsx' });

export const describeJavaScriptSyntax = (line: string, jsx = false) => {
  const language = jsx ? tsx : ts;
  const text = line.trim();
  // A patch usually has fragments, not the whole file. Recognize complete
  // statements and class members, filling in only a missing block body.
  const fragment = text.endsWith('{') ? `${text}}` : text;

  for (const asMember of [false, true]) {
    const source = asMember ? `class _ {\n${fragment}\n}` : fragment;
    const tree = language.parse(source);
    if (hasSyntaxErrors(tree)) continue;

    const body = asMember
      ? tree.topNode.firstChild?.getChild('ClassBody')
      : tree.topNode;
    let node = body?.firstChild;
    if (asMember) node = node?.nextSibling;
    if (!node || node.name === '}') continue;
    let tail = node.nextSibling;
    while (tail?.name === 'LineComment' || tail?.name === 'BlockComment') {
      tail = tail.nextSibling;
    }
    if (tail && tail.name !== '}') continue;
    if (node.name === 'ExportDeclaration') node = node.lastChild ?? node;

    const name =
      node.getChild('VariableDefinition') ??
      node.getChild('PropertyDefinition');
    return { kind: node.name, name: name && source.slice(name.from, name.to) };
  }
};
