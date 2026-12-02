import { Markdown } from '@/shared/ui/markdown';

export const DiffAiThreadMessage = ({
  author,
  text,
}: {
  author: string;
  text: string;
}) => (
  <div className="min-w-0 space-y-1">
    <strong className="block">{author}</strong>
    <Markdown text={text} />
  </div>
);
