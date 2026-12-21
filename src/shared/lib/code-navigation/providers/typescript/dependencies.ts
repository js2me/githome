import ts from 'typescript-legacy';
// Prefer imports referenced by the expression under the pointer. For example,
// for "service.run()" follow the declaration of service and its constructor.
export function dependencies(
  source: ts.SourceFile,
  checker: ts.TypeChecker,
  position?: number,
) {
  const names = new Set<string>();
  const seen = new Set<ts.Node>();
  function visit(node: ts.Node) {
    if (seen.has(node) || seen.size > 1000) return;
    seen.add(node);
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'require' &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    )
      names.add(node.arguments[0].text);
    if (ts.isIdentifier(node)) {
      for (const decl of checker.getSymbolAtLocation(node)?.declarations ??
        []) {
        if (decl.getSourceFile() !== source) continue;
        follow(decl);
      }
    }
    ts.forEachChild(node, visit);
  }
  function follow(decl: ts.Declaration) {
    if (ts.isBindingElement(decl)) {
      const owner = ts.findAncestor(
        decl,
        (node) => ts.isParameter(node) || ts.isVariableDeclaration(node),
      );
      if (owner) visit(owner);
      return;
    }
    const statement = ts.findAncestor(decl, ts.isImportDeclaration);
    if (statement && ts.isStringLiteral(statement.moduleSpecifier))
      names.add(statement.moduleSpecifier.text);
    else if (ts.isClassLike(decl)) decl.heritageClauses?.forEach(visit);
    else if (
      ts.isVariableDeclaration(decl) ||
      ts.isParameter(decl) ||
      ts.isPropertyDeclaration(decl) ||
      ts.isTypeAliasDeclaration(decl)
    )
      visit(decl);
    else if (ts.isFunctionLike(decl) && decl.type) visit(decl.type);
  }
  if (position !== undefined) {
    let token: ts.Node = source;
    while (true) {
      const child: ts.Node | undefined = ts.forEachChild(token, (n) =>
        n.getStart() <= position && position < n.end ? n : undefined,
      );
      if (!child) break;
      token = child;
    }
    if (!ts.isIdentifier(token) && !ts.isPrivateIdentifier(token)) return names;
    if (
      token.parent &&
      ts.isPropertyAccessExpression(token.parent) &&
      token.parent.name === token
    )
      visit(token.parent.expression);
    else visit(token);
    if (
      token.parent &&
      ts.isPropertyAccessExpression(token.parent) &&
      token.parent.expression.kind === ts.SyntaxKind.ThisKeyword
    ) {
      const owner = ts.findAncestor(token, ts.isClassLike);
      owner?.heritageClauses?.forEach(visit);
    }
    return names;
  }
  for (const statement of source.statements) {
    if (
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
    )
      names.add(statement.moduleSpecifier.text);
    if (ts.isExportAssignment(statement)) visit(statement.expression);
    if (
      ts.isExportDeclaration(statement) &&
      !statement.moduleSpecifier &&
      statement.exportClause
    )
      visit(statement.exportClause);
    if (
      ts.isVariableStatement(statement) &&
      statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    )
      visit(statement);
    if (ts.isClassLike(statement)) statement.heritageClauses?.forEach(visit);
  }
  return names;
}
