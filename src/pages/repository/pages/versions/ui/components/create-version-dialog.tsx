import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { CreateVersionVM } from '../../model/create-version';

const input = 'glass-input w-full rounded-lg px-3 py-2 font-normal';
export const CreateVersionDialog = withPropsViewModel(
  CreateVersionVM,
  (_props) => {
    const model = _props.model;
    const titleId = createUniqueId();
    return (
      <GlassDialog
        ref={model.bindDialog}
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-[min(32rem,calc(100%-2rem))] overflow-y-auto p-5"
        closeOnBackdrop={!model.pending}
        onCancel={(event) => {
          event.preventDefault();
          if (!model.pending) _props.onClose();
        }}
        onClose={_props.onClose}
      >
        <h2 id={titleId} class="mb-4 font-semibold text-lg">
          {t(model.isRelease ? 'versions.newRelease' : 'versions.newTag')}
        </h2>
        <form
          class="grid gap-4 text-sm"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void model.submit({
              tag: String(data.get('tag') ?? ''),
              ref: String(data.get('ref') ?? ''),
              name: String(data.get('name') ?? ''),
              description: String(data.get('description') ?? ''),
            });
          }}
        >
          {!model.draft ? (
            <p role="status">{t('common.loading')}</p>
          ) : (
            <fieldset disabled={model.pending} class="grid min-w-0 gap-3">
              {model.prefillFailed && (
                <p role="status">{t('versions.prefillFailed')}</p>
              )}
              <label class="grid gap-1 font-medium">
                {t('versions.tag')}
                <input
                  ref={(element) =>
                    bindElement(element, () => model.bindTagInput)
                  }
                  class={`${input} font-mono`}
                  name="tag"
                  value={model.draft.tag}
                  required
                />
              </label>
              {model.isRelease && (
                <label class="grid gap-1 font-medium">
                  {t('versions.releaseName')}
                  <input class={input} name="name" value={model.draft.name} />
                </label>
              )}
              <label class="grid gap-1 font-medium">
                {t(model.isRelease ? 'versions.releaseRef' : 'versions.ref')}
                <input
                  class={`${input} font-mono`}
                  name="ref"
                  value={model.draft.ref}
                  required={!model.isRelease}
                />
              </label>
              <label class="grid gap-1 font-medium">
                {t(
                  model.isRelease ? 'versions.description' : 'versions.message',
                )}
                <textarea
                  class={input}
                  name="description"
                  rows={model.isRelease ? 7 : 3}
                  value={model.draft.description}
                />
              </label>
            </fieldset>
          )}
          {model.error != null && (
            <p
              role="alert"
              class="wrap-anywhere text-red-600 dark:text-red-400"
            >
              {model.error instanceof Error
                ? model.error.message
                : t('versions.createFailed')}
            </p>
          )}
          <div class="flex justify-end gap-2">
            <button
              class="glass-control rounded-lg px-3 py-2"
              type="button"
              disabled={model.pending}
              onClick={_props.onClose}
            >
              {t('common.cancel')}
            </button>
            <button
              class="glass-control rounded-lg bg-[var(--glass-selected)] px-3 py-2 font-semibold text-[var(--glass-accent)] disabled:opacity-50"
              type="submit"
              disabled={model.pending || !model.draft}
            >
              {t(model.pending ? 'common.loading' : 'common.save')}
            </button>
          </div>
        </form>
      </GlassDialog>
    );
  },
);
