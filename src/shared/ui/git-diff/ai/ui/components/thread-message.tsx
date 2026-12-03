import { Markdown } from '@/shared/ui/markdown/ui';

export const DiffAiThreadMessage = ({
  author,
  text,
  attachments,
}: {
  author: string;
  text: string;
  attachments?: string[];
}) => (
  <div className="min-w-0 space-y-1">
    <strong className="block">{author}</strong>
    <Markdown text={text} />
    {Boolean(attachments?.length) && (
      <p className="break-all text-fg-muted text-xs">
        📎 {attachments?.join(', ')}
      </p>
    )}
  </div>
);
