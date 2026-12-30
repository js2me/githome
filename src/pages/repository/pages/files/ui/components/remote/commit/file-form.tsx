import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { readmeHeading } from '@/shared/api/gitlab/endpoints/repository/initial/commit';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { CodeCommit, Layers, TrashBin } from '@/shared/lib/solid/icons';
import type { EditMode } from '../../../../model/remote/edit';
import { snapshotPointer } from '../../../../model/remote/safety/lfs';
import { FilesPageVM } from '../../../../model/vm';
import { CommitFields } from './commit-fields';
import { Editor } from './editor';
import { Upload } from './upload';
import './commit.css';

export const FileForm = (props: { mode: EditMode }) => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const mode = props.mode;
  const creating =
    mode === 'create' || mode === 'upload' || mode === 'directory';
  const upload = mode === 'upload' || mode === 'replace';
  const selected = model.selectedFilePath ?? '';
  const directory = selected.slice(0, selected.lastIndexOf('/') + 1);
  const [path, setPath] = createSignal(
    ops.readme ? 'README.md' : creating ? directory : selected,
  );
  const [uploads, setUploads] = createSignal(0);
  const [changed, setChanged] = createSignal(mode !== 'edit');
  const multiple = () => uploads() > 1;
  const focusLoaded = (form: HTMLFormElement) => {
    if (creating || window.matchMedia('(pointer: coarse)').matches) return;
    // Edits render after the snapshot has arrived and the fieldset is enabled.
    requestAnimationFrame(() => {
      if (!form.isConnected || form.contains(document.activeElement)) return;
      form
        .querySelector<HTMLElement>('[data-initial-focus]')
        ?.focus({ preventScroll: true });
    });
  };
  const queued = () => Boolean(ops.queue?.actions.length);
  const directLfs = () =>
    mode === 'replace' && Boolean(snapshotPointer(ops.snapshot));
  const stagedOnly = () => multiple() || queued();
  const disabled = () =>
    ops.busy ||
    !changed() ||
    (mode === 'move' && path() === selected) ||
    (upload && !uploads());
  const choose = (files: File[]) => {
    ops.edited();
    if (creating) {
      const root = multiple()
        ? path().replace(/\/?$/, '/')
        : path().slice(0, path().lastIndexOf('/') + 1);
      const destination = root === '/' ? '' : root;
      setPath(files.length === 1 ? destination + files[0].name : destination);
    }
    setUploads(files.length);
  };
  return (
    <Show when={creating || ops.snapshot}>
      <form
        ref={focusLoaded}
        class="repository-remote-form"
        inert={ops.discarding}
        onInput={ops.edited}
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled()) return;
          const data = new FormData(event.currentTarget);
          if (stagedOnly()) void ops.stage(data);
          else void ops.submit(data);
        }}
      >
        <fieldset class="gh-dialog-body grid gap-4" disabled={ops.busy}>
          <Show when={directLfs()}>
            <p class="gh-hint">{t('files.lfsCommit')}</p>
          </Show>
          {upload && <Upload multiple={mode === 'upload'} onSelect={choose} />}
          {(mode === 'replace' || mode === 'chmod' || mode === 'move') && (
            <code class="wrap-anywhere whitespace-pre-wrap text-xs">
              {displayGitPath(selected)}
            </code>
          )}
          {(creating || mode === 'move') && (
            <label class="gh-field">
              {t(multiple() ? 'files.uploadFolder' : 'files.path')}
              <input
                class="gh-input font-mono"
                name="path"
                value={path()}
                required={!multiple()}
                data-initial-focus
                spellcheck={false}
                autocomplete="off"
                onInput={(event) => setPath(event.currentTarget.value)}
              />
              {mode === 'directory' && (
                <span class="gh-hint">{t('files.directoryHint')}</span>
              )}
            </label>
          )}
          {(mode === 'edit' || mode === 'create') && (
            <Editor
              initialContent={
                ops.readme ? readmeHeading(model.project) : undefined
              }
              creatingPath={mode === 'create' ? path() : undefined}
              onChange={mode === 'edit' ? setChanged : undefined}
            />
          )}
          {mode === 'delete' && (
            <p class="wrap-anywhere whitespace-pre-wrap">
              {t('files.deleteHint', { file: displayGitPath(selected) })}
            </p>
          )}
          {mode === 'chmod' && (
            <strong>
              {t(
                ops.snapshot?.execute_filemode
                  ? 'files.notExecutable'
                  : 'files.executable',
              )}
            </strong>
          )}
          <Show
            when={!queued()}
            fallback={<p class="gh-hint">{t('files.queueHint')}</p>}
          >
            <CommitFields />
          </Show>
        </fieldset>
        <footer class="gh-dialog-foot">
          <button
            type="button"
            class="gh-btn gh-btn-quiet me-auto"
            disabled={ops.writing}
            onClick={ops.dismiss}
          >
            {t('common.cancel')}
          </button>
          <Show when={!directLfs()}>
            <button
              type="button"
              name="stage"
              disabled={disabled()}
              class={cn('gh-btn', stagedOnly() && 'gh-btn-primary')}
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (!form) return;
                for (const field of form.querySelectorAll<HTMLInputElement>(
                  'input[required]',
                )) {
                  if (!field.reportValidity()) return;
                }
                void ops.stage(new FormData(form));
              }}
            >
              <Layers aria-hidden="true" />
              {t('files.stage')}
            </button>
          </Show>
          <Show when={!stagedOnly()}>
            <button
              type="submit"
              class={cn(
                'gh-btn',
                mode === 'delete' ? 'gh-btn-danger' : 'gh-btn-primary',
              )}
              disabled={disabled() || !ops.writableProject}
            >
              {mode === 'delete' ? (
                <TrashBin aria-hidden="true" />
              ) : (
                <CodeCommit aria-hidden="true" />
              )}
              {t(mode === 'delete' ? 'files.delete' : 'files.commitNow')}
            </button>
          </Show>
        </footer>
      </form>
    </Show>
  );
};
