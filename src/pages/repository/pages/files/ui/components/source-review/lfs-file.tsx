import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { ArrowDownToLine, ArrowUpToLine, File } from '@/shared/lib/solid/icons';
import type { LfsPointer } from '../../../model/remote/safety/lfs';
import { FilesPageVM } from '../../../model/vm';

export const LfsFile = (props: { pointer: LfsPointer }) => {
  const model = useViewModel(FilesPageVM);
  return (
    <section
      class="grid min-h-56 content-center justify-items-center gap-3 px-4 text-center"
      aria-label="Git LFS"
    >
      <File className="size-9 text-fg-muted" aria-hidden="true" />
      <h3 class="font-medium text-sm">
        Git LFS ·{' '}
        {props.pointer.size.toLocaleString(getLocale(), {
          style: 'unit',
          unit: 'byte',
          unitDisplay: 'long',
        })}
      </h3>
      <code class="gh-hint" title={props.pointer.oid}>
        SHA-256 · {props.pointer.oid.slice(0, 16)}…
      </code>
      <div class="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          class="gh-btn gh-btn-primary"
          onClick={() => model.operations.open('download')}
        >
          <ArrowDownToLine aria-hidden="true" />
          {t('files.download')}
        </button>
        <Show when={model.operations.canWrite}>
          <button
            type="button"
            class="gh-btn"
            onClick={() => model.operations.open('replace')}
          >
            <ArrowUpToLine aria-hidden="true" />
            {t('files.replace')}
          </button>
        </Show>
      </div>
    </section>
  );
};
