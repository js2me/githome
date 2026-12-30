import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { FilesPageVM } from '../../../../model/vm';
import { Editor } from './editor';
import './commit.css';

export const StagedEditor = () => {
  const ops = useViewModel(FilesPageVM).operations;
  return (
    <Show when={ops.staged} keyed>
      {(item) => (
        <form
          class="repository-remote-form"
          inert={ops.discarding}
          onSubmit={(event) => {
            event.preventDefault();
            const content = new FormData(event.currentTarget).get('content');
            if (ops.dirty && typeof content === 'string')
              ops.saveStaged(content);
          }}
        >
          <fieldset class="gh-dialog-body grid gap-3">
            <code class="wrap-anywhere whitespace-pre-wrap text-xs">
              {displayGitPath(item.file_path)}
            </code>
            <Editor initialContent={item.content} onChange={ops.changeStaged} />
          </fieldset>
          <footer class="gh-dialog-foot">
            <button type="button" class="gh-btn" onClick={ops.dismiss}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              class="gh-btn gh-btn-primary"
              disabled={!ops.dirty}
            >
              {t('files.saveStaged')}
            </button>
          </footer>
        </form>
      )}
    </Show>
  );
};
