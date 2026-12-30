import { useViewModel } from 'mobx-view-model-solid';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Link } from '@/shared/lib/solid/icons';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import { FilesPageVM } from '../../../model/vm';

const control =
  'inline-flex size-5 shrink-0 items-center justify-center rounded text-fg-muted hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue';
export const SourceLineActions = (props: {
  line: number;
  text: string;
  canLink: boolean;
  canAsk: boolean;
}) => {
  const model = useViewModel(FilesPageVM);

  const discussion = () =>
    props.canAsk ? model.sourceAi.threads.get(props.line) : undefined;
  const selection = () => {
    const range = model.activeLines;
    return range && props.line >= range.start && props.line <= range.end
      ? range
      : undefined;
  };
  const linkLabel = () => {
    const range = selection();
    return range && range.start !== range.end
      ? t('files.copyLineRange', { range: `${range.start}–${range.end}` })
      : t('files.copyLineLink', { line: props.line });
  };
  const aiLabel = () =>
    t('files.askAiAboutLine', {
      line: props.line,
    });
  return (
    <div
      class={cn(
        'flex select-none items-center pe-1',
        !discussion() &&
          selection()?.start !== props.line &&
          '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100',
      )}
    >
      {props.canLink && (
        <button
          aria-label={linkLabel()}
          title={linkLabel()}
          type="button"
          class={control}
          onClick={() => {
            const range = selection();
            if (range && model.canCopyPermalink) {
              void model.copyPermalink(range);
              return;
            }
            const url = model.fileUrl(
              range?.start ?? props.line,
              model.ref,
              range?.end,
            );
            if (url) void model.clipboard.copy(() => url);
          }}
        >
          <Link aria-hidden="true" className="size-3.5" />
        </button>
      )}
      {props.canAsk && (
        <button
          aria-label={aiLabel()}
          title={aiLabel()}
          type="button"
          data-source-ai-line={props.line}
          aria-expanded={Boolean(
            discussion() && model.sourceAi.activeLine === props.line,
          )}
          class={cn(control, discussion() && 'text-accent-blue')}
          onClick={() => model.sourceAi.toggle(props.line, props.text)}
        >
          <AiAgentIcon
            className="size-3.5"
            active={Boolean(discussion()?.thread.pending)}
          />
        </button>
      )}
    </div>
  );
};
