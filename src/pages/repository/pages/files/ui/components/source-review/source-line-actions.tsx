import { Link } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { FilesPageVM } from '../../../model/vm';

const control =
  'inline-flex size-5 shrink-0 items-center justify-center rounded text-fg-muted hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue';

export const SourceLineActions = observer(
  ({
    model,
    line,
    text,
    canLink,
    canAsk,
  }: {
    model: FilesPageVM;
    line: number;
    text: string;
    canLink: boolean;
    canAsk: boolean;
  }) => {
    const discussion = canAsk ? model.sourceAi.threads.get(line) : undefined;
    const isOpen = Boolean(discussion && model.sourceAi.activeLine === line);
    const linkLabel = t('files.copyLineLink', { line });
    const aiLabel = t('files.askAiAboutLine', { line });
    return (
      <div
        className={cn(
          'flex select-none items-center pe-1',
          !discussion &&
            '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100',
        )}
      >
        {canLink && (
          <button
            aria-label={linkLabel}
            title={linkLabel}
            type="button"
            className={control}
            onClick={() => {
              const url = model.fileUrl(line);
              if (url) void model.clipboard.copy(() => url);
            }}
          >
            <Link aria-hidden className="size-3.5" />
          </button>
        )}
        {canAsk && (
          <button
            aria-label={aiLabel}
            title={aiLabel}
            type="button"
            data-source-ai-line={line}
            aria-expanded={isOpen}
            className={cn(control, discussion && 'text-accent-blue')}
            onClick={() => model.sourceAi.toggle(line, text)}
          >
            <AiAgentIcon
              className="size-3.5"
              active={Boolean(discussion?.thread.pending)}
            />
          </button>
        )}
      </div>
    );
  },
);
