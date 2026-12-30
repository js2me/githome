import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { firstBranch } from '@/shared/api/gitlab/endpoints/repository/initial/commit';
import { t } from '@/shared/lib/i18n';
import {
  ArrowUpToLine,
  BookOpen,
  CodeFork,
  File,
  Folder,
} from '@/shared/lib/solid/icons';
import { FilesPageVM } from '../../model/vm';

export function EmptyRepository() {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  return (
    <section
      class="mx-auto mt-8 grid w-full min-w-0 max-w-xl gap-4"
      data-empty-repository
    >
      <h2 class="font-semibold text-xl">{t('files.emptyReadOnly')}</h2>
      <Show
        when={ops.writableProject}
        fallback={<p class="gh-hint">{t('files.readOnly')}</p>}
      >
        <div class="grid min-w-0 gap-2">
          <p>{t('initial.hint')}</p>
          <div class="flex min-w-0 flex-wrap items-center gap-2 text-fg-muted text-sm">
            <CodeFork aria-hidden="true" />
            {t('initial.branch')}
            <code class="wrap-anywhere font-semibold">
              {ops.queue?.branch || firstBranch(model.project)}
            </code>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <Show
            when={
              !ops.queue?.actions.some((row) => row.file_path === 'README.md')
            }
          >
            <button
              type="button"
              class="gh-btn gh-btn-primary"
              data-initial-readme
              onClick={() => ops.open('readme')}
            >
              <BookOpen aria-hidden="true" />
              {t('initial.readme')}
            </button>
          </Show>
          <button
            type="button"
            class="gh-btn"
            data-initial-upload
            onClick={() => ops.open('upload')}
          >
            <ArrowUpToLine aria-hidden="true" />
            {t('files.upload')}
          </button>
          <button
            type="button"
            class="gh-btn"
            data-initial-create
            onClick={() => ops.open('create')}
          >
            <File aria-hidden="true" />
            {t('files.create')}
          </button>
          <button
            type="button"
            class="gh-btn"
            data-initial-directory
            onClick={() => ops.open('directory')}
          >
            <Folder aria-hidden="true" />
            {t('files.directory')}
          </button>
        </div>
      </Show>
    </section>
  );
}
