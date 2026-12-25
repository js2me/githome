import { Markdown } from '@/shared/ui/markdown/ui';
export const DiffAiThreadMessage = (props: {
  author: string;
  text: string;
  attachments?: string[];
}) => {
  return (
    <div class="min-w-0 space-y-1">
      <strong class="block">{props.author}</strong>
      <Markdown text={props.text} />
      {Boolean(props.attachments?.length) && (
        <p class="break-all text-fg-muted text-xs">
          📎 {props.attachments?.join(', ')}
        </p>
      )}
    </div>
  );
};
