import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { ClockArrowRotateLeft } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import {
  type BlameAction,
  blameAge,
} from '../../../../model/remote/blame/page';
import type { Attribution } from '../../../../model/remote/blame/query';
import {
  type BlameSource,
  blameHref,
} from '../../../../model/remote/blame/source';
import { FilesPageVM } from '../../../../model/vm';

export const BlameGroup = (props: {
  group: Attribution;
  source: BlameSource;
  onChange: (action: BlameAction) => void;
}) => {
  const model = useViewModel(FilesPageVM);
  const { group, source } = props;
  const short = group.sha.slice(0, 8);
  const detail = () => model.commitLinks?.commit(group.sha);
  const date = group.date && new Date(group.date);
  return (
    <div class="repository-blame-group" data-blame-start={group.first}>
      <div class="repository-blame-info" data-age={blameAge(group.date)}>
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline gap-2">
            <Link
              href={detail()}
              onClick={model.operations.close}
              className="shrink-0 font-mono text-fg-link hover:underline"
              title={group.sha}
            >
              {short}
            </Link>
            <span class="truncate font-semibold" title={group.author}>
              {group.author}
            </span>
            {date && (
              <time
                class="ms-auto shrink-0 text-fg-muted"
                dateTime={group.date}
                title={date.toLocaleString(getLocale())}
              >
                {date.toLocaleDateString(getLocale(), {
                  day: 'numeric',
                  month: 'short',
                  year: '2-digit',
                })}
              </time>
            )}
          </div>
          <Link
            className="block truncate text-fg-muted hover:underline"
            href={detail()}
            onClick={model.operations.close}
            title={group.title}
          >
            {group.title || short}
          </Link>
        </div>
        <Show when={group.previous}>
          <button
            type="button"
            class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
            title={t('blame.earlier')}
            aria-label={`${t('blame.earlier')} · ${short}`}
            data-blame-earlier={group.first}
            disabled={model.operations.busy}
            onClick={() => props.onChange({ type: 'earlier', group })}
          >
            <ClockArrowRotateLeft aria-hidden="true" />
          </button>
        </Show>
      </div>
      <div class="repository-blame-lines">
        <For each={group.lines}>
          {(_, index) => {
            const line = () => group.first + index();
            return (
              <Link
                href={blameHref(model, source, line())}
                onClick={model.operations.close}
                className="block hover:text-fg-link hover:underline"
                data-blame-line={line()}
                aria-label={t('blame.openLine', { line: line() })}
                title={t('blame.openLine', { line: line() })}
              >
                {line()}
              </Link>
            );
          }}
        </For>
      </div>
      <pre dir="ltr">{group.lines.join('\n')}</pre>
    </div>
  );
};
