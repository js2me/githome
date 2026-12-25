import { createMemo } from 'solid-js';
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
export const DiffThreadVersionHint = (props: DiffThreadVersionHintInfo) => {
  const date = createMemo(() => new Date(props.changedAt));
  return (
    <>
      {!Number.isNaN(date().getTime()) && (
        <p
          class="mt-3 mr-diff-thread-version-hint min-w-0 rounded-md bg-canvas-default px-2.5 py-1.5 text-fg-muted text-xs [overflow-wrap:anywhere]"
          data-diff-thread-version-hint
        >
          <span
            class="mr-2 inline-block size-1.5 rounded-full bg-fg-muted align-middle"
            aria-hidden="true"
          />
          {t(
            props.target === 'file'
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
                      user={props.author}
                    >
                      {props.authorName}
                    </GitlabUserPopover>
                  );
                case slots.version:
                  return props.href ? (
                    <a
                      class="font-medium text-blue-700 underline decoration-current/40 underline-offset-2 hover:decoration-current dark:text-blue-400"
                      href={props.href}
                      target={props.external ? '_blank' : undefined}
                      rel={props.external ? 'noreferrer' : undefined}
                      onClick={(event) => {
                        if (
                          !props.onOpenVersion ||
                          event.defaultPrevented ||
                          event.button !== 0 ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return;
                        event.preventDefault();
                        props.onOpenVersion();
                      }}
                    >
                      {t('diff.threadVersionLink', {
                        version: props.versionNumber,
                      })}
                    </a>
                  ) : (
                    t('diff.threadVersionLink', {
                      version: props.versionNumber,
                    })
                  );
                case slots.time:
                  return (
                    <time
                      dateTime={props.changedAt}
                      title={date().toLocaleString(getLocale())}
                    >
                      {formatRelativeTime(props.changedAt, true)}
                    </time>
                  );
                default:
                  return part;
              }
            })}
        </p>
      )}
    </>
  );
};
