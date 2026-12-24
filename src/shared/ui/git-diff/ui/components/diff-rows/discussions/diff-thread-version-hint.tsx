import { mergeProps } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import type { DiffThreadVersionHintInfo } from '../../../../model/discussion-rows';
import { formatRelativeTime } from './format-relative-time';

const slots = {
  author: '__author__',
  version: '__version__',
  time: '__time__',
};
const slotPattern = /(__author__|__version__|__time__)/;
export const DiffThreadVersionHint = (_props: DiffThreadVersionHintInfo) => {
  const _values = mergeProps(
    {
      target: 'line',
    },
    _props,
  );
  const date = derived(() => new Date(_values.changedAt));
  return (
    <>
      {(() => {
        if (Number.isNaN(date.value.getTime())) return null;
        return (
          <p
            class="mt-3 mr-diff-thread-version-hint min-w-0 rounded-md bg-canvas-default px-2.5 py-1.5 text-fg-muted text-xs [overflow-wrap:anywhere]"
            data-diff-thread-version-hint
          >
            <span
              class="mr-2 inline-block size-1.5 rounded-full bg-fg-muted align-middle"
              aria-hidden="true"
            />
            {t(
              _values.target === 'file'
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
                        user={_values.author}
                      >
                        {_values.authorName}
                      </GitlabUserPopover>
                    );
                  case slots.version:
                    return _values.href ? (
                      <a
                        class="font-medium text-blue-700 underline decoration-current/40 underline-offset-2 hover:decoration-current dark:text-blue-400"
                        href={_values.href}
                        target={_values.external ? '_blank' : undefined}
                        rel={_values.external ? 'noreferrer' : undefined}
                        onClick={(event) => {
                          if (
                            !_values.onOpenVersion ||
                            event.defaultPrevented ||
                            event.button !== 0 ||
                            event.metaKey ||
                            event.ctrlKey ||
                            event.shiftKey ||
                            event.altKey
                          )
                            return;
                          event.preventDefault();
                          _values.onOpenVersion();
                        }}
                      >
                        {t('diff.threadVersionLink', {
                          version: _values.versionNumber,
                        })}
                      </a>
                    ) : (
                      t('diff.threadVersionLink', {
                        version: _values.versionNumber,
                      })
                    );
                  case slots.time:
                    return (
                      <time
                        dateTime={_values.changedAt}
                        title={date.value.toLocaleString(getLocale())}
                      >
                        {formatRelativeTime(_values.changedAt, true)}
                      </time>
                    );
                  default:
                    return part;
                }
              })}
          </p>
        );
      })()}
    </>
  );
};
