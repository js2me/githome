import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowLeft, FileCode } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import type {
  BlameAction,
  BlamePage,
} from '../../../../model/remote/blame/page';
import { blameHref } from '../../../../model/remote/blame/source';
import { FilesPageVM } from '../../../../model/vm';

export const BlameTools = (props: {
  page: BlamePage;
  onChange: (action: BlameAction) => void;
}) => {
  const model = useViewModel(FilesPageVM);
  const { page } = props;
  const { selection, sha } = page.source;
  return (
    <div class="repository-blame-tools">
      <Show when={page.previous}>
        <button
          type="button"
          class="gh-btn gh-btn-sm"
          disabled={model.operations.busy}
          data-blame-control="back"
          onClick={() => props.onChange({ type: 'back' })}
        >
          <ArrowLeft aria-hidden="true" />
          {t('blame.back')}
        </button>
      </Show>
      <Link
        className="gh-btn gh-btn-sm gh-btn-quiet font-mono"
        href={blameHref(model, page.source, page.start)}
        onClick={model.operations.close}
        title={`${t('blame.openFile')} · ${sha}`}
        aria-label={`${t('blame.openFile')} · ${sha.slice(0, 8)}`}
      >
        <FileCode aria-hidden="true" />
        {sha.slice(0, 8)}
      </Link>
      {selection && (
        <button
          type="button"
          class="gh-btn gh-btn-sm"
          data-blame-control="scope"
          disabled={model.operations.busy}
          onClick={() => props.onChange({ type: 'scope' })}
        >
          {page.range === selection ? t('blame.all') : t('blame.selection')}
        </button>
      )}
      <Show when={page.canIgnore}>
        <button
          type="button"
          class="gh-btn gh-btn-sm repository-blame-ignore"
          title=".git-blame-ignore-revs"
          aria-pressed={page.ignore}
          data-blame-control="ignore"
          disabled={model.operations.busy}
          onClick={() => props.onChange({ type: 'ignore' })}
        >
          <span aria-hidden="true" class="repository-blame-switch" />
          {t('blame.ignore')}
        </button>
      </Show>
    </div>
  );
};
