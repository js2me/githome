import type { SyntaxToken } from '@/shared/lib/syntax-highlight/shiki-highlighter';
export const sourceTokenSpans = (tokens: SyntaxToken[]) =>
  tokens.map((token) => {
    const flags = token.fontStyle ?? 0;
    return (
      <span
        // Tokens are immutable and kept in source order.
        style={{
          color: token.color,
          'font-style': flags & 1 ? 'italic' : undefined,
          'font-weight': flags & 2 ? 'bold' : undefined,
          'text-decoration': flags & 4 ? 'underline' : undefined,
        }}
      >
        {token.content}
      </span>
    );
  });
