import type { parser } from '@lezer/javascript';

type SyntaxTree = ReturnType<typeof parser.parse>;

export const hasSyntaxErrors = (tree: SyntaxTree) => {
  let hasError = false;
  tree.iterate({
    enter: ({ type }) => {
      if (type.isError) hasError = true;
    },
  });
  return hasError;
};

export const getSingleStatement = (tree: SyntaxTree) => {
  if (hasSyntaxErrors(tree)) return;
  const first = tree.topNode.firstChild;
  let next = first?.nextSibling;
  while (next && /Comment$/.test(next.name)) next = next.nextSibling;
  return next ? undefined : first;
};
