import { tokenizeRegex } from '../../model/regex-tokens';

const colors = {
  text: undefined,
  escape: 'text-[color:var(--syntax-literal)]',
  class: 'text-[color:var(--syntax-string)]',
  group: 'text-[color:var(--syntax-type)]',
  operator: 'text-[color:var(--syntax-keyword)]',
} as const;
export const RegexHighlight = (_props: { value: string }) => {
  return (
    <>
      {tokenizeRegex(_props.value).map(({ text, type }) => (
        <span class={colors[type]}>{text}</span>
      ))}
    </>
  );
};
