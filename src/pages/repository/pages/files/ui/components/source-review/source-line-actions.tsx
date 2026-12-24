import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Link } from '@/shared/lib/solid/icons';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { FilesPageVM } from '../../../model/vm';

const control =
  'inline-flex size-5 shrink-0 items-center justify-center rounded text-fg-muted hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue';
export const SourceLineActions = (_props: {
  model: FilesPageVM;
  line: number;
  text: string;
  canLink: boolean;
  canAsk: boolean;
}) => {
  const model = _props.model;
  const discussion = derived(() =>
    _props.canAsk ? model.sourceAi.threads.get(_props.line) : undefined,
  );
  const isOpen = derived(() =>
    Boolean(discussion.value && model.sourceAi.activeLine === _props.line),
  );
  const linkLabel = derived(() =>
    t('files.copyLineLink', {
      line: _props.line,
    }),
  );
  const aiLabel = derived(() =>
    t('files.askAiAboutLine', {
      line: _props.line,
    }),
  );
  return (
    <div
      class={cn(
        'flex select-none items-center pe-1',
        !discussion.value &&
          '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100',
      )}
    >
      {_props.canLink && (
        <button
          aria-label={linkLabel.value}
          title={linkLabel.value}
          type="button"
          class={control}
          onClick={() => {
            const url = model.fileUrl(_props.line);
            if (url) void model.clipboard.copy(() => url);
          }}
        >
          <Link aria-hidden="true" className="size-3.5" />
        </button>
      )}
      {_props.canAsk && (
        <button
          aria-label={aiLabel.value}
          title={aiLabel.value}
          type="button"
          data-source-ai-line={_props.line}
          aria-expanded={isOpen.value}
          class={cn(control, discussion.value && 'text-accent-blue')}
          onClick={() => model.sourceAi.toggle(_props.line, _props.text)}
        >
          <AiAgentIcon
            className="size-3.5"
            active={Boolean(discussion.value?.thread.pending)}
          />
        </button>
      )}
    </div>
  );
};
