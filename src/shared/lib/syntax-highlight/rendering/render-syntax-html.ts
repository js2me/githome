import { type SyntaxToken, syntaxHighlighter } from '../syntax-highlighter';

export const renderSyntaxTokensToHtml = (lines: SyntaxToken[][]) =>
  syntaxHighlighter.renderTokensToHtml(lines);
