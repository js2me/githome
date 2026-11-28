import { useContext } from 'react';
import { MarkdownBaseUrl } from './context';
import { MarkdownView } from './view';

export { MarkdownBaseUrl } from './context';

export const Markdown = (props: {
  text: string;
  className?: string;
  italic?: boolean;
}) => <MarkdownView {...props} baseUrl={useContext(MarkdownBaseUrl)} />;
