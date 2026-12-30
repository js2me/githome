import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { fileTemplateKind } from '../../../../model/remote/activity/templates';
import { changedLines, decodeContent } from '../../../../model/remote/edit';
import { FilesPageVM } from '../../../../model/vm';
import { TemplatePicker } from '../activity/template-picker';

export const Editor = (props: {
  initialContent?: string;
  creatingPath?: string;
  onChange?: (changed: boolean) => void;
}) => {
  const { snapshot } = useViewModel(FilesPageVM).operations;
  const initial = (
    props.initialContent ??
    (snapshot ? (decodeContent(snapshot.content) ?? '') : '')
  ).replaceAll(/\r\n?/g, '\n');
  const [value, setValue] = createSignal(initial);
  const [preview, setPreview] = createSignal(false);
  let gutter!: HTMLPreElement;
  let editor!: HTMLTextAreaElement;
  // Render the visible gutter only. A long file should not rebuild thousands
  // of line numbers on every inserted newline.
  const [first, setFirst] = createSignal(0);
  const rowHeight = 21;
  const count = createMemo(() => value().split('\n').length);
  const lines = createMemo(() =>
    Array.from(
      { length: Math.min(64, Math.max(0, count() - first())) },
      (_, index) => first() + index + 1,
    ).join('\n'),
  );
  const patch = createMemo(() =>
    preview() ? changedLines(initial, value()) : undefined,
  );
  const resume = () => {
    setPreview(false);
    editor.focus({ preventScroll: true });
  };
  const applyTemplate = (text: string) => {
    editor.value = text;
    editor.scrollTop = 0;
    editor.scrollLeft = 0;
    editor.setSelectionRange(0, 0);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    resume();
  };
  return (
    <div class="repository-source-editor">
      <div class="flex min-w-0 flex-wrap items-center gap-1">
        <button
          type="button"
          class="gh-btn gh-btn-sm gh-btn-quiet"
          aria-pressed={!preview()}
          onClick={resume}
        >
          {t('files.contents')}
        </button>
        <button
          type="button"
          class="gh-btn gh-btn-sm gh-btn-quiet"
          aria-pressed={preview()}
          onClick={() => setPreview(true)}
        >
          {t('review.changes')}
        </button>
        <Show when={fileTemplateKind(props.creatingPath ?? '')} keyed>
          {(kind) => (
            <TemplatePicker
              kind={kind}
              hasText={!!value()}
              onApply={applyTemplate}
            />
          )}
        </Show>
      </div>
      <div
        class="repository-source-fields"
        style={{ 'line-height': `${rowHeight}px` }}
        hidden={preview()}
      >
        <div aria-hidden="true" class="overflow-hidden">
          <pre
            ref={gutter}
            style={{ width: `calc(${String(count()).length}ch + 20px)` }}
          >
            {lines()}
          </pre>
        </div>
        <textarea
          ref={editor}
          data-initial-focus
          name="content"
          aria-label={t('files.contents')}
          value={initial}
          spellcheck={false}
          autocomplete="off"
          autocapitalize="off"
          wrap="off"
          onInput={(event) => {
            setValue(event.currentTarget.value);
            props.onChange?.(value() !== initial);
          }}
          onScroll={(event) => {
            const offset = Math.max(0, event.currentTarget.scrollTop);
            setFirst(Math.max(0, Math.floor(offset / rowHeight) - 1));
            gutter.style.transform = `translateY(-${offset - first() * rowHeight}px)`;
          }}
        />
      </div>
      <Show when={preview()}>
        <div class="repository-source-preview">
          <Show
            when={patch()}
            fallback={<p class="gh-hint p-4">{t('files.previewTooLarge')}</p>}
          >
            {(rows) => (
              <pre>
                <For
                  each={rows()}
                  fallback={
                    <span class="gh-hint p-4">{t('files.noChanges')}</span>
                  }
                >
                  {(line) => <span data-change={line[0]}>{line}</span>}
                </For>
              </pre>
            )}
          </Show>
        </div>
      </Show>
    </div>
  );
};
