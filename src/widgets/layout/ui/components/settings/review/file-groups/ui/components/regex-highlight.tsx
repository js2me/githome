import { tokenizeRegex } from '../../model/regex-tokens';

const colors = {
  text: undefined,
  escape: 'text-[color:var(--syntax-literal)]',
  class: 'text-[color:var(--syntax-string)]',
  group: 'text-[color:var(--syntax-type)]',
  operator: 'text-[color:var(--syntax-keyword)]',
} as const;

export const RegexHighlight = ({ value }: { value: string }) =>
  tokenizeRegex(value).map(({ offset, text, type }) => (
    <span key={offset} className={colors[type]}>
      {text}
    </span>
  ));
