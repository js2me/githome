import { useContext } from 'react';
import { MarkdownBaseUrl } from '../model/context';
import { MarkdownView } from './components/view';

export const Markdown = (props: {
  text: string;
  className?: string;
  italic?: boolean;
}) => <MarkdownView {...props} baseUrl={useContext(MarkdownBaseUrl)} />;
