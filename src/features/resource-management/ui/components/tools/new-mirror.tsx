import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { MirrorBranchFilter } from './branch-filter';
import { MirrorCredentials } from './credentials';

export function NewMirror() {
  const tools = useViewModel(ResourceVM).tools!;
  const [revision, setRevision] = createSignal(1);
  let details!: HTMLDetailsElement;
  const saved = () => {
    setRevision((value) => value + 1);
    details.open = false;
    queueMicrotask(() => details.querySelector('summary')?.focus());
  };
  return (
    <details ref={details}>
      <summary class="cursor-pointer font-semibold text-[var(--glass-accent)]">
        {t('management.addMirror')}
      </summary>
      <Show when={revision()} keyed>
        {(_revision) => (
          <fieldset
            data-mirror-draft
            class="resource-stack mt-3"
            onInput={tools.edit}
            onChange={tools.edit}
            ref={tools.track}
          >
            <MirrorCredentials />
            <MirrorBranchFilter protected />
            <label class="resource-check">
              <input type="checkbox" checked name="divergent" />
              {t('management.keep_divergent_refs')}
            </label>
            <button
              type="button"
              class="gh-btn gh-btn-primary"
              disabled={!tools.ready || !tools.edited}
              onClick={(event) =>
                void tools.create(
                  new FormData(event.currentTarget.form!),
                  saved,
                )
              }
            >
              {t('management.addMirror')}
            </button>
          </fieldset>
        )}
      </Show>
    </details>
  );
}
