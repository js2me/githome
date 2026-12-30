import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from '@/shared/lib/solid/icons';
import type {
  BlameAction,
  BlamePage,
} from '../../../../model/remote/blame/page';
import { FilesPageVM } from '../../../../model/vm';

export const BlameNavigation = (props: {
  page: BlamePage;
  onChange: (action: BlameAction) => void;
}) => {
  const model = useViewModel(FilesPageVM);
  const { page } = props;
  const paginated = page.start > page.range.start || page.end < page.range.end;
  return (
    <footer class="repository-blame-nav">
      <div class="repository-blame-age" title={t('blame.age')}>
        {t('blame.old')}
        <span aria-hidden="true" />
        {t('blame.new')}
      </div>
      <Show when={paginated}>
        <form
          class="repository-blame-jump"
          onSubmit={(event) => {
            event.preventDefault();
            const line = Number(new FormData(event.currentTarget).get('line'));
            if (line >= page.range.start && line <= page.range.end)
              props.onChange({ type: 'page', line, jump: true });
          }}
        >
          <input
            type="number"
            name="line"
            class="gh-input"
            aria-label={t('blame.jump')}
            disabled={model.operations.busy}
            min={page.range.start}
            max={page.range.end}
            placeholder={t('blame.line')}
            required
          />
          <button
            type="submit"
            class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
            title={t('blame.jump')}
            aria-label={t('blame.jump')}
            disabled={model.operations.busy}
          >
            <ArrowRight aria-hidden="true" />
          </button>
        </form>
      </Show>
      <div class="repository-blame-pages">
        <Show when={paginated}>
          <button
            type="button"
            class="gh-btn gh-btn-sm gh-btn-icon"
            aria-label={t('environments.previous')}
            title={t('environments.previous')}
            data-blame-control="previous"
            disabled={model.operations.busy || page.start === page.range.start}
            onClick={() =>
              props.onChange({ type: 'page', line: page.start - 1 })
            }
          >
            <ChevronLeft aria-hidden="true" />
          </button>
        </Show>
        <span role="status" class="tabular-nums" aria-live="polite">
          {page.start === page.end ? page.start : `${page.start}–${page.end}`} /{' '}
          {page.source.lines.length}
        </span>
        <Show when={paginated}>
          <button
            type="button"
            class="gh-btn gh-btn-sm gh-btn-icon"
            aria-label={t('environments.next')}
            title={t('environments.next')}
            data-blame-control="next"
            disabled={model.operations.busy || page.end === page.range.end}
            onClick={() => props.onChange({ type: 'page', line: page.end + 1 })}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </Show>
      </div>
    </footer>
  );
};
