import { observer } from 'mobx-react-lite';
import { getLocale, t } from '@/shared/lib/i18n';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import type { DiffThreadVersionHintInfo } from '../../../../model/discussion-rows';
import { formatRelativeTime } from './format-relative-time';

const slots = {
  author: '__author__',
  version: '__version__',
  time: '__time__',
};
const slotPattern = /(__author__|__version__|__time__)/;

export const DiffThreadVersionHint = observer(
  ({
    author,
    authorName,
    versionNumber,
    changedAt,
    target = 'line',
    href,
    external,
    onOpenVersion,
  }: DiffThreadVersionHintInfo) => {
    const date = new Date(changedAt);
    if (Number.isNaN(date.getTime())) return null;

    return (
      <p
        className="mt-3 mr-diff-thread-version-hint min-w-0 rounded-md bg-canvas-default px-2.5 py-1.5 text-fg-muted text-xs [overflow-wrap:anywhere]"
        data-diff-thread-version-hint
      >
        <span
          className="mr-2 inline-block size-1.5 rounded-full bg-fg-muted align-middle"
          aria-hidden
        />
        {t(
          target === 'file'
            ? 'diff.threadFileChanged'
            : 'diff.threadLineChanged',
          slots,
        )
          .split(slotPattern)
          .map((part) => {
            switch (part) {
              case slots.author:
                return (
                  <GitlabUserPopover
                    className="font-semibold text-fg-default [&:is(button)]:text-fg-link"
                    key={part}
                    user={author}
                  >
                    {authorName}
                  </GitlabUserPopover>
                );
              case slots.version:
                return href ? (
                  <a
                    className="font-medium text-blue-700 underline decoration-current/40 underline-offset-2 hover:decoration-current dark:text-blue-400"
                    href={href}
                    target={external ? '_blank' : undefined}
                    rel={external ? 'noreferrer' : undefined}
                    onClick={(event) => {
                      if (
                        !onOpenVersion ||
                        event.defaultPrevented ||
                        event.button !== 0 ||
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      onOpenVersion();
                    }}
                    key={part}
                  >
                    {t('diff.threadVersionLink', { version: versionNumber })}
                  </a>
                ) : (
                  t('diff.threadVersionLink', { version: versionNumber })
                );
              case slots.time:
                return (
                  <time
                    dateTime={changedAt}
                    title={date.toLocaleString(getLocale())}
                    key={part}
                  >
                    {formatRelativeTime(changedAt, true)}
                  </time>
                );
              default:
                return part;
            }
          })}
      </p>
    );
  },
);
