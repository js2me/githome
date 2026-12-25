import { useContext } from 'solid-js';
import { MarkdownBaseUrl } from '../model/context';
import { MarkdownView } from './components/view';
export const Markdown = (props: {
  text: string;
  className?: string;
  italic?: boolean;
}) => {
  return <MarkdownView {...props} baseUrl={useContext(MarkdownBaseUrl)} />;
};
