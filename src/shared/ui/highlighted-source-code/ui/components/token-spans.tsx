import type { SyntaxToken } from '@/shared/lib/syntax-highlight/shiki-highlighter';

export const sourceTokenSpans = (tokens: SyntaxToken[]) =>
  tokens.map((token, index) => {
    const flags = token.fontStyle ?? 0;
    return (
      <span
        // Tokens are immutable and kept in source order.
        // biome-ignore lint/suspicious/noArrayIndexKey: index identifies the span within a source line
        key={index}
        style={{
          color: token.color,
          fontStyle: flags & 1 ? 'italic' : undefined,
          fontWeight: flags & 2 ? 'bold' : undefined,
          textDecoration: flags & 4 ? 'underline' : undefined,
        }}
      >
        {token.content}
      </span>
    );
  });
