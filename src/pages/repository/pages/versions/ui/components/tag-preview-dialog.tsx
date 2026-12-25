import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { Lock } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { VersionsPageVM } from '../../model/vm';
import { TagPipeline } from './tag-pipeline';

const button = 'glass-control rounded-lg px-3 py-1.5 text-sm';
export const TagPreviewDialog = (props: { name: string }) => {
  const model = useViewModel(VersionsPageVM);

  const titleId = createUniqueId();
  return (
    <GlassDialog
      ref={model.bindTagPreview}
      onClose={(event) => {
        if (event.target === event.currentTarget) model.closeTagPreview();
      }}
      aria-labelledby={titleId}
      className="max-h-[90dvh] w-[min(38rem,calc(100%-2rem))] overflow-y-auto p-5"
    >
      <h2 id={titleId} class="wrap-anywhere mb-4 font-semibold text-lg">
        {props.name}
      </h2>
      {model.tag.error ? (
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <p role="alert">{t('versions.loadTagError')}</p>
          <button
            type="button"
            class={button}
            disabled={model.tag.isFetching}
            onClick={() => void model.tag.refetch()}
          >
            {t('common.retry')}
          </button>
        </div>
      ) : model.tag.data ? (
        <div class="space-y-3 text-sm">
          <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
            <dt class="text-fg-muted">{t('common.commit')}</dt>
            <dd>
              <CommitFilesLink
                sha={model.tag.data.commit.id ?? model.tag.data.commit.short_id}
                label={model.tag.data.commit.short_id}
                href={model.commitFilesHref(model.tag.data.commit)}
                onClick={model.closeTagPreview}
              />
            </dd>
            {model.tag.data.created_at && (
              <>
                <dt class="text-fg-muted">{t('versions.createdOn')}</dt>
                <dd>
                  <time dateTime={model.tag.data.created_at}>
                    {new Date(model.tag.data.created_at).toLocaleDateString(
                      getLocale(),
                      {
                        dateStyle: 'medium',
                      },
                    )}
                  </time>
                </dd>
              </>
            )}
          </dl>
          {model.tag.data.protected && (
            <p class="flex items-center gap-1.5 text-fg-muted">
              <Lock className="size-3.5" aria-hidden="true" />
              {t('versions.protectedTag')}
            </p>
          )}
          {model.tag.data.message && (
            <p class="wrap-anywhere whitespace-pre-wrap">
              {model.tag.data.message}
            </p>
          )}
          {model.project && (
            <TagPipeline
              project={model.project}
              tag={model.tag.data}
              variant="card"
            />
          )}
        </div>
      ) : (
        <p role="status" class="text-fg-muted text-sm">
          {t('common.loading')}
        </p>
      )}
      <div class="mt-4 flex justify-end">
        <button
          type="button"
          class={button}
          onClick={(event) => event.currentTarget.closest('dialog')?.close()}
        >
          {t('common.close')}
        </button>
      </div>
    </GlassDialog>
  );
};
