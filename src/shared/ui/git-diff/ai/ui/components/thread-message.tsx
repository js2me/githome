import { Markdown } from '@/shared/ui/markdown/ui';
export const DiffAiThreadMessage = (_props: {
  author: string;
  text: string;
  attachments?: string[];
}) => {
  return (
    <div class="min-w-0 space-y-1">
      <strong class="block">{_props.author}</strong>
      <Markdown text={_props.text} />
      {Boolean(_props.attachments?.length) && (
        <p class="break-all text-fg-muted text-xs">
          📎 {_props.attachments?.join(', ')}
        </p>
      )}
    </div>
  );
};
