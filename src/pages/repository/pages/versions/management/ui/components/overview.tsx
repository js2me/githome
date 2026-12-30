import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { Lock, Pencil, Plus, TrashBin } from '@/shared/lib/solid/icons';
import { VersionDialogVM } from '../../model/vm';
import { ReleaseLinks } from './release-links';

export function Overview() {
  const model = useViewModel(VersionDialogVM);
  return (
    <>
      <Show
        when={model.release}
        keyed
        fallback={
          model.state?.allowed && (
            <button
              type="button"
              class="gh-btn gh-btn-primary"
              data-version-create
              onClick={() => model.open('create')}
            >
              <Plus aria-hidden="true" />
              {t('versionActions.publish')}
            </button>
          )
        }
      >
        {(release) => (
          <>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold">{release.name || model.scope.name}</p>
                <time class="gh-hint" dateTime={release.released_at}>
                  {new Date(release.released_at).toLocaleString(getLocale(), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              </div>
              {model.state?.allowed && (
                <button
                  type="button"
                  class="gh-btn"
                  data-version-edit
                  onClick={() => model.open('edit')}
                >
                  <Pencil aria-hidden="true" />
                  {t('versionActions.edit')}
                </button>
              )}
            </div>
            <ReleaseLinks />
          </>
        )}
      </Show>
      {!model.state?.allowed ? (
        <p role="status" class="gh-hint">
          {t('versionActions.denied')}
        </p>
      ) : model.release ? (
        <div class="grid min-w-0 gap-2 border-border-default border-t pt-3">
          <p class="gh-hint">{t('versionActions.linked')}</p>
          <button
            class="gh-btn gh-btn-danger justify-self-start"
            type="button"
            data-version-delete-release
            onClick={() => model.open('removeRelease')}
          >
            <TrashBin aria-hidden="true" />
            {t('versionActions.removeRelease')}
          </button>
        </div>
      ) : model.mayRemoveTag ? (
        <div class="border-border-default border-t pt-3">
          <button
            type="button"
            class="gh-btn gh-btn-danger"
            data-version-delete-tag
            onClick={() => model.open('removeTag')}
          >
            <TrashBin aria-hidden="true" />
            {t('versionActions.removeTag')}
          </button>
        </div>
      ) : (
        <p class="gh-hint flex gap-2">
          <Lock aria-hidden="true" />
          {t('versionActions.protected')}
        </p>
      )}
    </>
  );
}
