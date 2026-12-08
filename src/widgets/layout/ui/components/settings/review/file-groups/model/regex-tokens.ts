type RegexTokenType = 'text' | 'escape' | 'class' | 'group' | 'operator';

interface RegexToken {
  offset: number;
  text: string;
  type: RegexTokenType;
}

// Tokenize the expression as text, including incomplete input while typing.
const syntax =
  /\\(?:[pP]\{[^}\n]*\}|u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|k<[^>\n]*>|\d+|[^\n])?|\[(?:\\[^\n]|[^\]\\\n])*\]?|\(\?(?:[:=!]|<[=!]|<[^>\n]*>|[ims-]+:)?|[()]|\{\d+(?:,\d*)?\}\??|[+*?]\??|[.^$|]/g;

export const tokenizeRegex = (pattern: string): RegexToken[] => {
  const tokens: RegexToken[] = [];
  let from = 0;
  for (const match of pattern.matchAll(syntax)) {
    const { index } = match;
    const [text] = match;
    if (from < index) {
      tokens.push({
        offset: from,
        text: pattern.slice(from, index),
        type: 'text',
      });
    }
    const first = text[0];
    const type =
      first === '\\'
        ? 'escape'
        : first === '['
          ? 'class'
          : first === '(' || first === ')'
            ? 'group'
            : 'operator';
    tokens.push({ offset: index, text, type });
    from = index + text.length;
  }
  if (from < pattern.length) {
    tokens.push({ offset: from, text: pattern.slice(from), type: 'text' });
  }
  return tokens;
};
