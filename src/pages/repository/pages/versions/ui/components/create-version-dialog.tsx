import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { CreateVersionVM } from '../../model/create-version';

const input = 'glass-input w-full rounded-lg px-3 py-2 font-normal';

export const CreateVersionDialog = withPropsViewModel(
  CreateVersionVM,
  ({ model, onClose }) => {
    const titleId = useId();
    const { isRelease, draft, pending, error } = model;
    return (
      <GlassDialog
        ref={model.bindDialog}
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-[min(32rem,calc(100%-2rem))] overflow-y-auto p-5"
        closeOnBackdrop={!pending}
        onCancel={(event) => {
          event.preventDefault();
          if (!pending) onClose();
        }}
        onClose={onClose}
      >
        <h2 id={titleId} className="mb-4 font-semibold text-lg">
          {t(isRelease ? 'versions.newRelease' : 'versions.newTag')}
        </h2>
        <form
          className="grid gap-4 text-sm"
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
          {!draft ? (
            <p role="status">{t('common.loading')}</p>
          ) : (
            <fieldset disabled={pending} className="grid min-w-0 gap-3">
              {model.prefillFailed && (
                <p role="status">{t('versions.prefillFailed')}</p>
              )}
              <label className="grid gap-1 font-medium">
                {t('versions.tag')}
                <input
                  ref={model.bindTagInput}
                  className={`${input} font-mono`}
                  name="tag"
                  defaultValue={draft.tag}
                  required
                />
              </label>
              {isRelease && (
                <label className="grid gap-1 font-medium">
                  {t('versions.releaseName')}
                  <input
                    className={input}
                    name="name"
                    defaultValue={draft.name}
                  />
                </label>
              )}
              <label className="grid gap-1 font-medium">
                {t(isRelease ? 'versions.releaseRef' : 'versions.ref')}
                <input
                  className={`${input} font-mono`}
                  name="ref"
                  defaultValue={draft.ref}
                  required={!isRelease}
                />
              </label>
              <label className="grid gap-1 font-medium">
                {t(isRelease ? 'versions.description' : 'versions.message')}
                <textarea
                  className={input}
                  name="description"
                  rows={isRelease ? 7 : 3}
                  defaultValue={draft.description}
                />
              </label>
            </fieldset>
          )}
          {error != null && (
            <p
              role="alert"
              className="wrap-anywhere text-red-600 dark:text-red-400"
            >
              {error instanceof Error
                ? error.message
                : t('versions.createFailed')}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              className="glass-control rounded-lg px-3 py-2"
              type="button"
              disabled={pending}
              onClick={onClose}
            >
              {t('common.cancel')}
            </button>
            <button
              className="glass-control rounded-lg bg-[var(--glass-selected)] px-3 py-2 font-semibold text-[var(--glass-accent)] disabled:opacity-50"
              type="submit"
              disabled={pending || !draft}
            >
              {t(pending ? 'common.loading' : 'common.save')}
            </button>
          </div>
        </form>
      </GlassDialog>
    );
  },
);
