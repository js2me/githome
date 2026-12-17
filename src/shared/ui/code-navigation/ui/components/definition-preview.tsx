import type { Definition } from '@/shared/lib/code-navigation/core/types';
import { t } from '@/shared/lib/i18n';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import type { Preview } from '../../model/vm';
import { DefinitionHeader } from './definition-header';
import { DefinitionList } from './definition-list';

export function DefinitionPreview({
  entry,
  close,
  back,
  select,
}: {
  entry: Preview;
  close: () => void;
  back?: () => void;
  select: (target: Definition) => void;
}) {
  const { target, choices, content, x, y } = entry;
  const line = target?.range.start.line ?? 1;
  const offset = Math.max(0, line - 4);
  const above = y > window.innerHeight / 2;
  return (
    <div
      role="dialog"
      aria-label={t('navigation.definition')}
      data-definition-preview=""
      className="fixed z-[1000] flex max-h-[45vh] w-[min(44rem,95vw)] flex-col overflow-hidden rounded-xl border bg-white text-fg-default shadow-2xl dark:bg-gray-900"
      style={{
        left: Math.max(
          6,
          Math.min(
            x - 24,
            window.innerWidth - Math.min(704, window.innerWidth * 0.95) - 8,
          ),
        ),
        ...(above ? { bottom: window.innerHeight - y + 16 } : { top: y + 16 }),
      }}
    >
      <DefinitionHeader entry={entry} back={back} close={close} />
      {target && content !== undefined ? (
        <div
          key={target.path + line}
          className="overflow-auto py-2 text-sm"
          data-nav-path={target.path}
          data-nav-offset={offset}
        >
          <HighlightedSourceCode
            filePath={target.path}
            content={content}
            linkedRange={{ start: line - offset, end: line - offset }}
            lineOffset={offset}
          />
        </div>
      ) : choices?.length ? (
        <DefinitionList choices={choices} select={select} />
      ) : (
        <div role="status" className="p-3 text-sm">
          {t(
            entry.error
              ? 'navigation.error'
              : choices
                ? 'navigation.missing'
                : 'common.loading',
          )}
        </div>
      )}
    </div>
  );
}
